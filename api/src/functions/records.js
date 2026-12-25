const { app } = require("@azure/functions");
const sql = require("mssql");
const { createClient } = require("@supabase/supabase-js");
const { validateRecord } = require("../validation");

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  })
  : null;

let poolPromise;

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function getAuthenticatedUser(request) {
  const authorization = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) throw new ApiError(401, "Sign in to access saved records.");
  if (!supabase) throw new ApiError(503, "The records API authentication is not configured.");

  const { data, error } = await supabase.auth.getUser(match[1]);
  if (error || !data.user) throw new ApiError(401, "Your sign-in is invalid or has expired. Sign in again.");
  return data.user;
}

async function getPool() {
  if (!process.env.SQL_CONNECTION_STRING) {
    throw new ApiError(503, "The records API database is not configured.");
  }
  if (!poolPromise) {
    poolPromise = sql.connect(process.env.SQL_CONNECTION_STRING).catch((error) => {
      poolPromise = undefined;
      throw error;
    });
  }
  return poolPromise;
}

function jsonResponse(status, body) {
  return {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
    jsonBody: body
  };
}

async function handleRequest(request, operation) {
  try {
    const user = await getAuthenticatedUser(request);
    return await operation(user);
  } catch (error) {
    if (error instanceof ApiError) return jsonResponse(error.status, { error: error.message });
    console.error("Volunteer records API request failed.", error);
    return jsonResponse(500, { error: "The records request could not be completed." });
  }
}

app.http("listRecords", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "records",
  handler: (request) => handleRequest(request, async (user) => {
    const pool = await getPool();
    const result = await pool.request()
      .input("ownerUserId", sql.UniqueIdentifier, user.id)
      .query(`
        SELECT
          CONVERT(varchar(36), [id]) AS [id],
          [organization_name] AS [organizationName],
          [volunteer_name] AS [volunteerName],
          [representative_name] AS [representativeName],
          [event_name] AS [eventName],
          CONVERT(char(10), [event_date], 23) AS [eventDate],
          [service_location] AS [serviceLocation],
          [hours] AS [hours],
          [service_notes] AS [serviceNotes],
          [signature] AS [signature],
          [submitted_at] AS [submittedAt]
        FROM [dbo].[VolunteerServiceRecords]
        WHERE [owner_user_id] = @ownerUserId
        ORDER BY [event_date] DESC, [submitted_at] DESC
      `);
    return jsonResponse(200, { records: result.recordset });
  })
});

app.http("createRecord", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "records",
  handler: (request) => handleRequest(request, async (user) => {
    let input;
    try {
      input = await request.json();
    } catch {
      throw new ApiError(400, "Request body must contain valid JSON.");
    }
    const validation = validateRecord(input);
    if (validation.error) throw new ApiError(400, validation.error);

    const record = validation.record;
    const submittedAt = new Date();
    const pool = await getPool();
    const result = await pool.request()
      .input("ownerUserId", sql.UniqueIdentifier, user.id)
      .input("organizationName", sql.NVarChar(120), record.organizationName)
      .input("volunteerName", sql.NVarChar(100), record.volunteerName)
      .input("representativeName", sql.NVarChar(100), record.representativeName)
      .input("eventName", sql.NVarChar(120), record.eventName)
      .input("eventDate", sql.Date, new Date(`${record.eventDate}T00:00:00.000Z`))
      .input("serviceLocation", sql.NVarChar(150), record.serviceLocation)
      .input("hours", sql.Decimal(6, 2), record.hours)
      .input("serviceNotes", sql.NVarChar(sql.MAX), record.serviceNotes)
      .input("signature", sql.NVarChar(sql.MAX), record.signature)
      .input("submittedAt", sql.DateTimeOffset, submittedAt)
      .query(`
        INSERT INTO [dbo].[VolunteerServiceRecords] (
          [owner_user_id], [organization_name], [volunteer_name],
          [representative_name], [event_name], [event_date], [service_location],
          [hours], [service_notes], [signature], [submitted_at]
        )
        OUTPUT
          CONVERT(varchar(36), INSERTED.[id]) AS [id],
          INSERTED.[organization_name] AS [organizationName],
          INSERTED.[volunteer_name] AS [volunteerName],
          INSERTED.[representative_name] AS [representativeName],
          INSERTED.[event_name] AS [eventName],
          CONVERT(char(10), INSERTED.[event_date], 23) AS [eventDate],
          INSERTED.[service_location] AS [serviceLocation],
          INSERTED.[hours] AS [hours],
          INSERTED.[service_notes] AS [serviceNotes],
          INSERTED.[signature] AS [signature],
          INSERTED.[submitted_at] AS [submittedAt]
        VALUES (
          @ownerUserId, @organizationName, @volunteerName, @representativeName,
          @eventName, @eventDate, @serviceLocation, @hours, @serviceNotes,
          @signature, @submittedAt
        )
      `);
    return jsonResponse(201, { record: result.recordset[0] });
  })
});

app.http("deleteRecord", {
  methods: ["DELETE"],
  authLevel: "anonymous",
  route: "records/{id}",
  handler: (request) => handleRequest(request, async (user) => {
    const recordId = request.params.id;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(recordId)) {
      throw new ApiError(400, "A valid record ID is required.");
    }
    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.UniqueIdentifier, recordId)
      .input("ownerUserId", sql.UniqueIdentifier, user.id)
      .query(`
        DELETE FROM [dbo].[VolunteerServiceRecords]
        WHERE [id] = @id AND [owner_user_id] = @ownerUserId
      `);
    if (result.rowsAffected[0] === 0) throw new ApiError(404, "The record was not found.");
    return { status: 204 };
  })
});

# Volunteer Hours Record

### Purpose
To simplify the volunteer hours process, this record serves as a web app to track the volunteer hours of volunteers with a one-year maximum (default; can be changed) history. The app is meant for representatives (admin level) to use, not the volunteer.

## Project layout
- `src/` contains the static web app, browser scripts, styles, configuration, and assets.
- `server/` contains the Azure Functions API, Azure SQL schema, and API tests.

## Exporting Records
The web app allows the representative to download an .xlsx file of the volunteer's history on the "Service history for __" section.
<img src="src/assets/record_example.png" width=1000>
The exported .xlsx file shows more recent events first.

## Login and database setup
The app uses Supabase Authentication with email and password, an Azure Functions API, and Azure SQL Database. The browser never connects directly to SQL. The API verifies each Supabase access token and limits list, create, and delete operations to records owned by that signed-in account. Organization-wide or administrator access is not enabled; it can be added later in the API authorization layer without exposing database access to the browser.

1. Create a Supabase project and enable email/password sign-in. Set its project URL and publishable key (or legacy anon key) in [`src/supabase-config.js`](src/supabase-config.js).
2. Create an Azure SQL Database and run [`server/schema.sql`](server/schema.sql) against it.
3. Create an Azure Function App using the Node.js 20 runtime. Deploy the contents of the `server` folder as the Function App.
4. Configure these Function App application settings: `SQL_CONNECTION_STRING` (Azure SQL connection string), `SUPABASE_URL` (the same project URL), and `SUPABASE_ANON_KEY` (the same public key used by the browser). Keep the SQL connection string only in the Function App's protected settings (or Key Vault); never put it in a browser config file or commit it. Configure Azure SQL networking to allow only the Function App's required access (for example, private networking or its outbound IPs); do not open the database to all networks.
5. By default, the frontend calls `/api` on its own origin. If the static site and Function App use different origins, set `recordsApiBaseUrl` in [`src/server-config.js`](src/server-config.js) to the Function App URL ending in `/api`, and add the static site origin to the Function App's allowed CORS origins.
6. Set the Supabase project's Site URL to where the app is hosted and add that URL to its allowed redirect URLs. Password reset links redirect back to the app.
7. Serve the contents of `src/` from an HTTP(S) web server rather than opening `src/index.html` directly.

The API uses parameterized SQL and checks the authenticated account on every operation. Configure its SQL identity with only the database permissions it needs. To run API validation tests locally, run `npm test` from the `server` directory.

For local testing, use the **Test mode (skip login)** button in the header to open the app without connecting to Supabase or the API. Only test-mode records are stored in browser local storage. The selection is saved in this browser and takes effect after the page reloads; use **Exit test mode** to return to normal sign-in. Test mode bypasses authentication and database access, so do not deploy the app with test mode enabled or use it for sensitive records.

The Supabase URL and publishable/anon key are public client settings; never put a Supabase service-role key in the frontend. Records saved while signed in are stored in Azure SQL and are private to that Supabase account. Records previously stored in browser local storage are not uploaded automatically; export or retain those records before switching the live app to the database. Downloaded Excel files remain a useful backup.

## License
Distributed under the [MIT LICENSE](LICENSE).

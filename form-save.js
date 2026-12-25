(() => {
    const form = document.querySelector("#hours-form");
    const result = document.querySelector("#result");
    const formStatus = document.querySelector("#form-status");
    const signatureCanvas = window.Signature.canvas;
    const signaturePad = window.Signature.pad;
    const recordFields = {
    organizationName: document.querySelector("#record-organization"),
    volunteerName: document.querySelector("#record-volunteer"),
    representativeName: document.querySelector("#record-representative"),
    eventName: document.querySelector("#record-event"),
    eventDate: document.querySelector("#record-date"),
      serviceLocation: document.querySelector("#record-location"),
      hours: document.querySelector("#record-hours"),
      serviceNotes: document.querySelector("#record-notes")
    };

    const formatHours = (value) => {
      const hours = Number(value);
      if (!Number.isFinite(hours)) return "0 hours";
      const formatted = Number(hours.toFixed(2)).toString();
      return `${formatted} ${hours === 1 ? "hour" : "hours"}`;
    };

    const safeText = (value) => value == null ? "—" : value.toString().trim() || "—";
    const storageKey = "volunteer-service-records-v1";
    const recordsApiBaseUrl = (window.SERVER_CONFIG && window.SERVER_CONFIG.recordsApiBaseUrl) || "/api";
    const historyPanel = document.querySelector("#history-panel");
    const historyRows = document.querySelector("#history-rows");
    let savedRecords = [];
    let visibleHistoryRecords = [];
    let visibleHistoryName = "";

    function readSavedRecords() {
      const saved = localStorage.getItem(storageKey);
      if (saved === null) return [];
      const records = JSON.parse(saved);
      if (!Array.isArray(records)) throw new Error("Saved volunteer records have an invalid format.");
      const validRecords = records.every((record) =>
        record &&
        ["organizationName", "volunteerName", "representativeName", "eventName", "eventDate", "serviceLocation", "serviceNotes", "submittedAt"]
          .every((field) => typeof record[field] === "string") &&
        Number.isFinite(record.hours) &&
        typeof record.signature === "string" &&
        record.signature.startsWith("data:image/png;base64,")
      );
      if (!validRecords) throw new Error("Saved volunteer records are incomplete.");
      return records;
    }

    async function requestRecords(path = "", options = {}) {
      if (!window.AppAuth || typeof window.AppAuth.getAccessToken !== "function") {
        throw new Error("The records API authentication is unavailable. Reload the page and sign in again.");
      }
      const token = await window.AppAuth.getAccessToken();
      const response = await fetch(`${recordsApiBaseUrl.replace(/\/$/, "")}/records${path}`, {
        ...options,
        headers: {
          ...(options.headers || {}),
          authorization: `Bearer ${token}`
        }
      });
      if (!response.ok) {
        let message = `The records API returned status ${response.status}.`;
        try {
          const body = await response.json();
          if (body && typeof body.error === "string") message = body.error;
        } catch {
          // Keep the status-based message when the API response is not JSON.
        }
        throw new Error(message);
      }
      if (response.status === 204) return null;
      return response.json();
    }

    async function loadSavedRecords() {
      if (window.AppAuth && window.AppAuth.isTestMode()) {
        savedRecords = readSavedRecords();
        return savedRecords;
      }
      const response = await requestRecords();
      if (!response || !Array.isArray(response.records)) {
        throw new Error("The records API returned an invalid history.");
      }
      savedRecords = response.records;
      return savedRecords;
    }

    function volunteerKey(name) {
      return name.trim().replace(/\s+/g, " ").toLocaleLowerCase();
    }

    function dateValue(date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
    // The cuttoff date is one year prior by default.
    // To change the cuttoff date: modify cutoffYear(if needed) and/or cutoffMonth in the getHistoryDateRange function.
    function getHistoryDateRange(now = new Date()) {
      // The cutoff is one year prior, same month as now, and the day is the minimum of today's date or the last day of that month in the cutoff year.
      const cutoffYear = now.getFullYear() - 1;
      // Get the last day of the current month in the cutoff year
      const lastDayOfCutoffMonth = new Date(cutoffYear, now.getMonth() + 1, 0).getDate();
      // Use the smaller of today's date or the last day of the cutoff month to avoid invalid dates (e.g., Feb 30)
      const cutoff = new Date(cutoffYear, now.getMonth(), Math.min(now.getDate(), lastDayOfCutoffMonth));
      return { start: dateValue(cutoff), end: dateValue(now) };
    }

    function displayDate(value) {
      return new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric"
      }).format(new Date(`${value}T00:00:00`));
    }

    function showHistory(name, records) {
      const key = volunteerKey(name);
      const range = getHistoryDateRange();
      visibleHistoryRecords = records
        .filter((record) =>
          volunteerKey(record.volunteerName) === key &&
          record.eventDate >= range.start &&
          record.eventDate <= range.end
        )
        .sort((a, b) => b.eventDate.localeCompare(a.eventDate) || b.submittedAt.localeCompare(a.submittedAt));
      historyRows.replaceChildren();

      for (const record of visibleHistoryRecords) {
        const row = document.createElement("tr");
        for (const value of [
          displayDate(record.eventDate),
          record.eventName,
          formatHours(record.hours),
          record.serviceLocation,
          record.representativeName
        ]) {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.append(cell);
        }
        const signatureCell = document.createElement("td");
        const signatureImage = document.createElement("img");
        signatureImage.className = "history-signature";
        signatureImage.src = record.signature;
        signatureImage.alt = `Signature by ${record.representativeName}`;
        signatureCell.append(signatureImage);
        row.append(signatureCell);

        const actionsCell = document.createElement("td");
        const deleteButton = document.createElement("button");
        deleteButton.className = "history-delete-button";
        deleteButton.type = "button";
        deleteButton.textContent = "Delete";
        deleteButton.setAttribute(
          "aria-label",
          `Delete ${record.eventName} from ${displayDate(record.eventDate)}`
        );
        deleteButton.addEventListener("click", async () => {
          if (!window.confirm(`Delete "${record.eventName}" from ${displayDate(record.eventDate)}? This cannot be undone.`)) {
            return;
          }
          deleteButton.disabled = true;
          const recordIndex = savedRecords.indexOf(record);
          if (recordIndex === -1) {
            formStatus.textContent = "Could not delete this event because it is no longer in the saved history.";
            deleteButton.disabled = false;
            return;
          }
          try {
            if (window.AppAuth && window.AppAuth.isTestMode()) {
              const updatedRecords = savedRecords.filter((_, index) => index !== recordIndex);
              localStorage.setItem(storageKey, JSON.stringify(updatedRecords));
              savedRecords = updatedRecords;
            } else {
              if (!record.id) throw new Error("This event has no database ID and cannot be deleted.");
              await requestRecords(`/${encodeURIComponent(record.id)}`, { method: "DELETE" });
              savedRecords = savedRecords.filter((savedRecord) => savedRecord.id !== record.id);
            }
          } catch (error) {
            formStatus.textContent = `Could not delete this event: ${error.message}`;
            deleteButton.disabled = false;
            return;
          }
          showHistory(name, savedRecords);
          formStatus.textContent = `Deleted "${record.eventName}" from ${displayDate(record.eventDate)}.`;
        });
        actionsCell.append(deleteButton);
        row.append(actionsCell);
        historyRows.append(row);
      }

      if (!visibleHistoryRecords.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 7;
        cell.textContent = "No events in this one-year history window.";
        row.append(cell);
        historyRows.append(row);
      }

      document.querySelector("#download-history-button").disabled = visibleHistoryRecords.length === 0;
      const totalHours = visibleHistoryRecords.reduce((total, record) => total + Number(record.hours), 0);
      const firstMatch = records.find((record) => volunteerKey(record.volunteerName) === key);
      visibleHistoryName = firstMatch ? firstMatch.volunteerName : name.trim();
      document.querySelector("#history-title").textContent = `Service history for ${visibleHistoryName}`;
      document.querySelector("#history-summary").textContent =
        `${visibleHistoryRecords.length} event${visibleHistoryRecords.length === 1 ? "" : "s"} · ${formatHours(totalHours)} total · ${displayDate(range.start)} – ${displayDate(range.end)}`;
      historyPanel.hidden = false;
    }

    document.querySelector("#volunteer-name").addEventListener("input", () => {
      historyPanel.hidden = true;
      visibleHistoryRecords = [];
    });

    document.querySelector("#view-history-button").addEventListener("click", async () => {
      const name = document.querySelector("#volunteer-name").value.trim();
      if (!name) {
        formStatus.textContent = "Enter a volunteer name to view their saved service history.";
        document.querySelector("#volunteer-name").focus();
        return;
      }
      try {
        await loadSavedRecords();
        showHistory(name, savedRecords);
        formStatus.textContent = visibleHistoryRecords.length
          ? `Showing ${visibleHistoryRecords.length} saved event${visibleHistoryRecords.length === 1 ? "" : "s"} for ${name}.`
          : `No events from ${displayDate(getHistoryDateRange().start)} through today for ${name}.`;
      } catch (error) {
        formStatus.textContent = `Could not load saved service history: ${error.message}`;
      }
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      if (!window.Signature.hasSignature()) {
        signaturePad.setAttribute("aria-invalid", "true");
        signatureCanvas.setAttribute("aria-invalid", "true");
        formStatus.textContent = "Please add the representative's handwritten signature before creating the record.";
        signatureCanvas.focus();
        return;
      }
      const values = new FormData(form);
      const eventDateValue = values.get("eventDate");

      for (const [name, element] of Object.entries(recordFields)) {
        const rawValue = values.get(name);
        element.textContent = name === "hours"
          ? formatHours(rawValue)
          : safeText(rawValue);
      }

      const date = new Date(`${eventDateValue}T00:00:00`);
      recordFields.eventDate.textContent = new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric"
      }).format(date);

      if (safeText(values.get("serviceLocation")) === "—") {
        recordFields.serviceLocation.textContent = "On-site / not specified";
      }

      if (safeText(values.get("serviceNotes")) === "—") {
        recordFields.serviceNotes.textContent = "No additional notes recorded.";
      }

      const signatureImage = window.Signature.toBlackDataURL();
      document.querySelector("#record-signature").src = signatureImage;
      const newRecord = {
        organizationName: safeText(values.get("organizationName")),
        volunteerName: safeText(values.get("volunteerName")),
        representativeName: safeText(values.get("representativeName")),
        eventName: safeText(values.get("eventName")),
        eventDate: eventDateValue.toString(),
        serviceLocation: safeText(values.get("serviceLocation")) === "—"
          ? "On-site / not specified"
          : safeText(values.get("serviceLocation")),
        hours: Number(values.get("hours")),
        serviceNotes: safeText(values.get("serviceNotes")) === "—"
          ? "No additional notes recorded."
          : safeText(values.get("serviceNotes")),
        signature: signatureImage,
        submittedAt: new Date().toISOString()
      };

      const submitButton = form.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      let savedSuccessfully = true;
      let saveError;
      let historyRefreshError;
      if (window.AppAuth && window.AppAuth.isTestMode()) {
        try {
          const updatedRecords = [...readSavedRecords(), newRecord];
          localStorage.setItem(storageKey, JSON.stringify(updatedRecords));
          savedRecords = updatedRecords;
        } catch (error) {
          savedRecords = [...savedRecords, newRecord];
          savedSuccessfully = false;
          saveError = error;
        }
      } else {
        let savedRecord;
        try {
          const response = await requestRecords("", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(newRecord)
          });
          if (!response || !response.record) throw new Error("The records API did not confirm the saved record.");
          savedRecord = response.record;
        } catch (error) {
          savedRecords = [...savedRecords, newRecord];
          savedSuccessfully = false;
          saveError = error;
        }
        if (savedRecord) {
          try {
            savedRecords = await loadSavedRecords();
          } catch (error) {
            savedRecords = [savedRecord, ...savedRecords.filter((record) => record.id !== savedRecord.id)];
            historyRefreshError = error;
          }
        }
      }
      showHistory(newRecord.volunteerName, savedRecords);

      result.hidden = false;
      const historyRange = getHistoryDateRange();

      if (!savedSuccessfully) {
        formStatus.textContent = `Record created, but saving could not be confirmed: ${saveError.message} Check history before trying again.`;
      } else if (newRecord.eventDate < historyRange.start || newRecord.eventDate > historyRange.end) {
        formStatus.textContent = historyRefreshError
          ? `Service record saved, but history could not be refreshed: ${historyRefreshError.message}`
          : "Service record saved, but its date is outside the one-year history window.";
      } else if (historyRefreshError) {
        formStatus.textContent = `Service record saved, but history could not be refreshed: ${historyRefreshError.message}`;
      } else {
        formStatus.textContent = `Service record saved. ${visibleHistoryRecords.length} event${visibleHistoryRecords.length === 1 ? "" : "s"} are on file for ${newRecord.volunteerName}.`;
      }
      submitButton.disabled = false;
      result.scrollIntoView({ behavior: "smooth", block: "start" });
    });


    document.querySelector("#print-button").addEventListener("click", () => window.print());

    document.querySelector("#download-history-button").addEventListener("click", () => {
      if (!visibleHistoryRecords.length) {
        formStatus.textContent = "There are no saved service events to download for this volunteer.";
        return;
      }
      window.Signature.downloadHistory(visibleHistoryRecords, visibleHistoryName, displayDate, formStatus);
    });

    document.querySelector("#edit-button").addEventListener("click", () => {
      result.hidden = true;
      formStatus.textContent = "Service record hidden. Edit the form and create a new record when ready.";
      document.querySelector("#volunteer-name").focus();
    });
})();
/**
 * INVOICE DISPATCH & DELIVERY TRACKING SYSTEM - BACKEND ENGINE
 * Relational Architecture Version with 'Sent'/'Delivered' State Management
 */



const TAB_INVOICES = "Invoices";
const TAB_COMPANY = "Master_Company";
const TAB_ADDRESSES = "Master_Addresses";

const PREFIX_ENTRY = "ENT-";
const START_ENTRY_NO = 1000;
const PREFIX_COMPANY = "C";
const PREFIX_ADDRESS = "A";

function doGet(e) {
    setupDatabase();
    return HtmlService.createHtmlOutputFromFile('index')
        .setTitle('Document Dispatch Tracker')
        .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Ensures all relational database tables exist with correct schemas.
 */
function setupDatabase() {
    const ss = getDatabase_();

    // 1. Setup Master Company Table
    let compSheet = ss.getSheetByName(TAB_COMPANY);
    if (!compSheet) {
        compSheet = ss.insertSheet(TAB_COMPANY);
        const headers = ["Company ID", "Company Name"];
        compSheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
        compSheet.setFrozenRows(1);
    }

    // 2. Setup Master Addresses Table
    let addrSheet = ss.getSheetByName(TAB_ADDRESSES);
    if (!addrSheet) {
        addrSheet = ss.insertSheet(TAB_ADDRESSES);
        const headers = ["Address ID", "Company ID", "Place Sent (City)", "PIN Code", "Official Address"];
        addrSheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
        addrSheet.setFrozenRows(1);
    }

    // 3. Setup Transactional Invoices Table
    let invSheet = ss.getSheetByName(TAB_INVOICES);
    if (!invSheet) {
        invSheet = ss.insertSheet(TAB_INVOICES);
        const headers = [
            "Entry No.", "Company ID", "Address ID", "Company Name", "Date Sent", 
            "Doc Type", "Addressee", "Invoice/Credit Note No.", "Place Sent (City)", 
            "PIN Code", "Official Address", "Method", "Postal Service Provider", 
            "Docket No.", "Status", "Date of Delivery", "Notes"
        ];
        invSheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
        invSheet.setFrozenRows(1);
    }
}


/**
 * Normalization helper functions
 */
function normalize(str) {
    return str ? str.toString().replace(/\s+/g, " ").trim().toLowerCase() : "";
}

function normalizeAddress(str) {
    return str ? str.toString().replace(/\s+/g, " ").trim() : "";
}

/**
 * Fetches data from all three database tables, formats them into structured JSON,
 * and returns it to power the frontend auto-complete and search without latency.
 */
function fetchLightweightCache() {
    try {
        const ss = getDatabase_();
        
        // Fetch Master Companies
        const compSheet = ss.getSheetByName(TAB_COMPANY);
        const compData = compSheet.getDataRange().getDisplayValues().slice(1);
        const formattedCompanies = compData.map(row => ({
            companyId: row[0],
            company: row[1]
        }));

        // Fetch Master Addresses
        const addrSheet = ss.getSheetByName(TAB_ADDRESSES);
        const addrData = addrSheet.getDataRange().getDisplayValues().slice(1);
        const formattedAddresses = addrData.map(row => ({
            addressId: row[0],
            companyId: row[1],
            city: row[2],
            pinCode: row[3],
            address: normalizeAddress(row[4])
        }));

        // Fetch Transactional Invoices
        const invSheet = ss.getSheetByName(TAB_INVOICES);
        const invData = invSheet.getDataRange().getDisplayValues().slice(1);
        const formattedInvoices = invData.map(row => ({
            entryId: row[0],
            companyId: row[1],
            addressId: row[2],
            company: row[3],
            dateSent: row[4],
            docType: row[5],
            addressee: row[6],
            invoiceNo: row[7],
            city: row[8],
            pinCode: row[9],
            officialAddress: normalizeAddress(row[10]),
            method: row[11],
            postalProvider: row[12],
            docketNo: row[13],
            status: row[14], // 'Sent' or 'Delivered'
            dateDelivered: row[15],
            notes: row[16]
        })).reverse(); // Reverse to show newest first

        // Explicit JSON Return Payload
        return JSON.stringify({
            success: true,
            data: {
                companies: formattedCompanies,
                addresses: formattedAddresses,
                invoices: formattedInvoices
            }
        });

    } catch (error) {
        return JSON.stringify({ success: false, message: "Cache Engine Error: " + error.toString() });
    }
}

/**
 * Generates the next primary key using the last known row's ID prefix.
 */
function generateNextId(sheet, prefix, startNumber) {
    const lastRow = sheet.getLastRow();
    if (lastRow <= 1) return prefix + startNumber;
    
    const lastIdValue = sheet.getRange(lastRow, 1).getValue().toString();
    const numericPart = parseInt(lastIdValue.replace(prefix, ""), 10);
    
    if (isNaN(numericPart)) return prefix + (startNumber + lastRow);
    return prefix + (numericPart + 1);
}

/**
 * Saves a new record. Handles relational branching for brand new companies/addresses.
 */
function submitInvoiceData(payloadString) {
    const lock = LockService.getScriptLock();
    try {
        lock.waitLock(10000);
        const payload = JSON.parse(payloadString);
        const ss = getDatabase_();
        
        let cId = payload.companyId;
        let aId = payload.addressId;

        // Path: Brand New Company -> Write to both masters
        if (payload.isNewCompany === "true") {
            const compSheet = ss.getSheetByName(TAB_COMPANY);
            cId = generateNextId(compSheet, PREFIX_COMPANY, 1000);
            compSheet.appendRow([cId, payload.company]);
            
            const addrSheet = ss.getSheetByName(TAB_ADDRESSES);
            aId = generateNextId(addrSheet, PREFIX_ADDRESS, 5000);
            addrSheet.appendRow([aId, cId, payload.city, payload.pinCode, payload.address]);
        } 
        // Path: Existing Company but Brand New Address -> Write to address master only
        else if (payload.isNewAddress === "true") {
            const addrSheet = ss.getSheetByName(TAB_ADDRESSES);
            aId = generateNextId(addrSheet, PREFIX_ADDRESS, 5000);
            addrSheet.appendRow([aId, cId, payload.city, payload.pinCode, payload.address]);
        }

        // Write Transaction to Invoices Sheet
        const invSheet = ss.getSheetByName(TAB_INVOICES);
        const eId = generateNextId(invSheet, PREFIX_ENTRY, START_ENTRY_NO);
        
        // Date formatting utility
        const formatDt = (isoStr) => {
            if (!isoStr) return "";
            const pts = isoStr.split('-');
            return pts.length === 3 ? `${pts[2]}-${pts[1]}-${pts[0]}` : isoStr;
        };

        const finalRow = [
            eId, cId, aId, payload.company, formatDt(payload.dateSent), payload.docType,
            payload.addressee, payload.invoiceNo, payload.city, payload.pinCode,
            payload.address, payload.method, payload.provider, payload.docketNo,
            payload.status, formatDt(payload.dateDelivered), payload.notes
        ];
        
        invSheet.appendRow(finalRow);
        
        return JSON.stringify({ success: true, message: `Record ${eId} Saved Successfully.` });

    } catch (error) {
        return JSON.stringify({ success: false, message: "Database Save Error: " + error.toString() });
    } finally {
        lock.releaseLock();
    }
}

/**
 * Safely updates delivery status and date. If date is blank, it reverts to 'Sent'.
 */
function updateDeliveryStatus(entryId, deliveryDate) {
    const lock = LockService.getScriptLock();
    try {
        lock.waitLock(10000);
        const ss = getDatabase_();
        const sheet = ss.getSheetByName(TAB_INVOICES);
        const data = sheet.getRange("A:A").getValues();
        
        let targetRow = -1;
        for(let i=0; i < data.length; i++) {
            if(data[i][0] === entryId) {
                targetRow = i + 1;
                break;
            }
        }
        
        if(targetRow !== -1) {
            // Determine new status based on presence of deliveryDate
            const newStatus = deliveryDate ? 'Delivered' : 'Sent';
            
            sheet.getRange(targetRow, 15).setValue(newStatus); // Column O: Status
            
            // Format or Clear Date
            let formattedDate = "";
            if (deliveryDate) {
                const parts = deliveryDate.split('-');
                if(parts.length === 3) formattedDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
            }
            sheet.getRange(targetRow, 16).setValue(formattedDate); // Column P: Date
            
            return JSON.stringify({ success: true, message: `Record ${entryId} updated to ${newStatus}.` });
        }
        return JSON.stringify({ success: false, message: "Record not found in database." });
        
    } catch (error) {
        return JSON.stringify({ success: false, message: "Update Error: " + error.toString() });
    } finally {
        lock.releaseLock();
    }
}

/**
 * Safely deletes a row given an entry ID.
 */
function deleteInvoiceEntry(entryId) {
    const lock = LockService.getScriptLock();
    try {
        lock.waitLock(10000);
        const ss = getDatabase_();
        const sheet = ss.getSheetByName(TAB_INVOICES);
        const data = sheet.getRange("A:A").getValues();
        
        let targetRow = -1;
        for(let i=0; i < data.length; i++) {
            if(data[i][0] === entryId) {
                targetRow = i + 1;
                break;
            }
        }
        
        if (targetRow !== -1) {
            sheet.deleteRow(targetRow);
            return JSON.stringify({ success: true, message: `Record ${entryId} has been deleted.` });
        }
        return JSON.stringify({ success: false, message: "Record not found for deletion." });
        
    } catch (error) {
        return JSON.stringify({ success: false, message: "Delete Error: " + error.toString() });
    } finally {
        lock.releaseLock();
    }
}

function updateInvoiceEntry(payloadString) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const payload = JSON.parse(payloadString);
    const ss = getDatabase_();
    const compSheet = ss.getSheetByName(TAB_COMPANY);
    const addrSheet = ss.getSheetByName(TAB_ADDRESSES);
    const invSheet  = ss.getSheetByName(TAB_INVOICES);

    if (!payload.entryId) {
      return JSON.stringify({ success: false, message: "Missing Entry ID for update operation." });
    }

    let cId = payload.companyId;
    let aId = payload.addressId;

    if (payload.isNewCompany === "true") {
      cId = generateNextId(compSheet, PREFIX_COMPANY, 1000);
      compSheet.appendRow([cId, payload.company]);
      aId = generateNextId(addrSheet, PREFIX_ADDRESS, 5000);
      addrSheet.appendRow([aId, cId, payload.city, payload.pinCode, payload.address]);
    } else if (payload.isNewAddress === "true") {
      aId = generateNextId(addrSheet, PREFIX_ADDRESS, 5000);
      addrSheet.appendRow([aId, cId, payload.city, payload.pinCode, payload.address]);
    }

    const formatDt = (isoStr) => {
      if (!isoStr) return "";
      const pts = isoStr.split('-');
      return pts.length === 3 ? `${pts[2]}-${pts[1]}-${pts[0]}` : isoStr;
    };

    const data = invSheet.getRange("A:A").getValues();
    let targetRow = -1;
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === payload.entryId) { targetRow = i + 1; break; }
    }
    if (targetRow === -1) {
      return JSON.stringify({ success: false, message: "Entry ID not found. Update aborted." });
    }

    const updatedRow = [
      cId, aId, payload.company, formatDt(payload.dateSent), payload.docType,
      payload.addressee, payload.invoiceNo, payload.city, payload.pinCode,
      payload.address, payload.method, payload.provider, payload.docketNo,
      payload.status, formatDt(payload.dateDelivered), payload.notes
    ];
    invSheet.getRange(targetRow, 2, 1, updatedRow.length).setValues([updatedRow]);

    return JSON.stringify({ success: true, message: `Record ${payload.entryId} updated successfully.` });
  } catch (error) {
    return JSON.stringify({ success: false, message: "Database Update Error: " + error.toString() });
  } finally {
    lock.releaseLock();
  }
}
// Set SPREADSHEET_ID in Apps Script project settings; never commit a real ID.
function getDatabase_() {
    const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
    if (!id) throw new Error('Configure SPREADSHEET_ID in Script Properties.');
    return SpreadsheetApp.openById(id);
}

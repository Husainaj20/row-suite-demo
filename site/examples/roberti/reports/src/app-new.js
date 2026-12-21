/* Roberti data formatting and existing CSV / Excel reports. UI lives in ui.js. */

// Helper functions
const qs = (selector) => document.querySelector(selector);
const qsa = (selector) => Array.from(document.querySelectorAll(selector));

// Parse a date string into a Date treated as LOCAL date when the string
// is a date-only ISO string (YYYY-MM-DD). This avoids the browser
// interpreting date-only strings as UTC and shifting the day for
// timezones west of UTC.
function parseDateAsLocal(dateInput) {
  if (!dateInput && dateInput !== 0) return null;
  const s = String(dateInput).trim();

  // Match YYYY-MM-DD (no time component) and construct as local date
  const isoDateOnly = /^(\d{4})-(\d{2})-(\d{2})$/;
  const m = s.match(isoDateOnly);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const d = Number(m[3]);
    const dt = new Date(y, mo, d);
    return isNaN(dt.getTime()) || dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d ? null : dt;
  }

  // Fallback to normal Date parsing for other formats (includes datetimes)
  const dt = new Date(s);
  return isNaN(dt.getTime()) ? null : dt;
}

// (Previously had an addOneDay helper here; no longer needed)

// Convert string to Title Case
function toTitleCase(str) {
  if (!str) return '';
  return String(str)
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

// Format currency with thousand separators
function formatCurrency(value) {
  if (value == null || value === '') return '';
  
  // Remove non-numeric characters except decimal and minus
  const numStr = String(value).replace(/[^0-9.-]/g, '');
  const num = parseFloat(numStr);
  
  if (isNaN(num)) return value;
  
  // Format with thousand separators
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
  
  return '$' + formatted;
}

// Format date as MM/DD/YYYY
function formatDate(value) {
  if (!value || value === '') return '';
  
  const dateStr = String(value).trim();
  const date = parseDateAsLocal(dateStr);

  if (!date) return value; // Return original if invalid
  
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const year = date.getFullYear();
  
  return `${month}/${day}/${year}`;
}

// Check if field is a currency field
function isCurrencyField(fieldKey) {
  const currencyFields = [
    'appraised value', 'calculated value', 'acquisition price', 'valueinuse',
    'appraisedvalue', 'calculatedvalue', 'acquisitionprice'
  ];
  return currencyFields.includes(fieldKey.toLowerCase());
}

// Check if field is a date field
function isDateField(fieldKey) {
  const dateFields = [
    'repair start', 'repair end', 'escrow open', 'escrow close',
    'ctc scheduled', 'ctc approved', 'offer made date', 'sale date',
    'date inspected', 'purchasesale date', 'escrow pending close',
    'repairstart', 'repairend', 'escrowopen', 'escrowclose',
    'ctcscheduled', 'ctcapproved', 'offermadedate', 'saledate',
    'dateinspected', 'purchasesaledate', 'escrowpendingclose',
    'offers made date'
  ];
  return dateFields.includes(fieldKey.toLowerCase());
}

// Calculate repair status based on eligibility and repair dates
function calculateRepairStatus(record) {
  const eligibility = String(getRecordValue(record, 'Eligibility') || '').toLowerCase();
  
  // Only calculate repair status if eligibility is ASP
  if (eligibility !== 'asp') {
    return '';
  }
  
  const repairStart = String(getRecordValue(record, 'Repair Start') || '').trim();
  const repairEnd = String(getRecordValue(record, 'Repair End') || '').trim();
  
  // If repair end date is filled, status is Complete
  if (repairEnd) {
    return 'Complete';
  }
  
  // If repair start date is filled (but not end), status is In Construction
  if (repairStart) {
    return 'In Construction';
  }
  
  // If neither date is filled, status is Pending
  return 'Pending';
}

// Check if record has multiple buyers
function hasMultipleBuyers(record) {
  const buyerName = String(getRecordValue(record, 'Buyer Name') || '');
  const buyers = buyerName.split(/\r?\n/).map(b => b.trim()).filter(b => b.length > 0);
  return buyers.length > 1;
}


function expandRowsForMultipleBuyers(dataRows, buyerNameColumnIndex) {
  const expandedRows = [];
  
  // Skip header row (first row)
  const headerRow = dataRows[0];
  expandedRows.push(headerRow);
  
  // Process data rows
  for (let i = 1; i < dataRows.length; i++) {
    const row = dataRows[i];
    const buyerNameValue = row[buyerNameColumnIndex] || '';
    
    // Split by newline (\n), carriage return (\r), or carriage return + newline (\r\n)
    const buyers = String(buyerNameValue).split(/\r?\n/).map(b => b.trim()).filter(b => b.length > 0);
    
    if (buyers.length === 0) {
      // No buyers, add row as-is
      expandedRows.push(row);
    } else if (buyers.length === 1) {
      // Single buyer, add row as-is
      expandedRows.push(row);
    } else {
      // Multiple buyers - first buyer gets full row
      const firstRow = [...row];
      firstRow[buyerNameColumnIndex] = buyers[0];
      expandedRows.push(firstRow);
      
      // Additional buyers get empty row except buyer name
      for (let j = 1; j < buyers.length; j++) {
        const emptyRow = row.map(() => '');
        emptyRow[buyerNameColumnIndex] = buyers[j];
        expandedRows.push(emptyRow);
      }
    }
  }
  
  return expandedRows;
}

// Helper function to format a value for export based on field type
function formatExportValue(value, fieldKey) {
  if (!value || value === '') return value;
  
  if (isCurrencyField(fieldKey)) {
    return formatCurrency(value);
  } else if (isDateField(fieldKey)) {
    return formatDate(value);
  }
  
  return value;
}

// Helper function to get a field value with flexible name matching
function getRecordValue(record, fieldName) {
  const key = getFieldKey(record, fieldName);
  return key === undefined ? null : record[key];
}

// Generate report based on type and format
async function generateReport(reportType, format) {

  const filtered = getFilteredRecords();

  
  // Extract just the records (getFilteredRecords returns {record, originalIndex})
  const records = filtered.map(item => item.record);
  
  try {
    if (reportType === 'data') {
      await exportData(records, format);
    } else if (reportType === 'citySummary') {
      await exportCitySummary(records, format);
    } else if (reportType === 'fullReport') {
      await exportFullReport(records, format);
    }

  } catch (err) {
    console.error('Report generation error:', err);
    throw err;
  }
}

// 1. Export Data - Clean export of filtered records
async function exportData(records, format) {

  const exportFields = state.fields.map(f => f.key); // Use currently visible columns
  const data = [];
  
  // Header row
  const headers = state.fields.map(f => f.label);
  data.push(headers);
  
  // Data rows
  records.forEach(record => {
    const row = exportFields.map(field => {
      const value = getRecordValue(record, field);
      const rawValue = value !== undefined && value !== null ? String(value) : '';
      return formatExportValue(rawValue, field);
    });
    data.push(row);
  });
  
  if (format === 'csv') {
    downloadCSV(data, '710_Sales_Data_Export');
  } else if (format === 'xlsx') {
    // Find Buyer Name column index
    const buyerNameIndex = exportFields.findIndex(f => 
      f === 'Buyer Name' || f === 'buyerName' || f.toLowerCase() === 'buyer name'
    );
    
    // Expand rows for multiple buyers if Buyer Name column exists
    const expandedData = buyerNameIndex >= 0 
      ? expandRowsForMultipleBuyers(data, buyerNameIndex)
      : data;
    
    await downloadXLSX(expandedData, '710_Sales_Data_Export', 'Data');
  } else if (format === 'pdf') {
    downloadPDF_Data(data, '710_Sales_Data_Export');
  }
}

// 2. City Summary Report - Summary tables by city
async function exportCitySummary(records, format) {
  // Group records by city (normalize to title case to avoid duplicates)
  const cities = {};
  records.forEach(record => {
    const rawCity = String(record.City || record.city || 'Unknown');
    // Normalize to title case: "SOUTH PASADENA" -> "South Pasadena"
    const city = rawCity.toLowerCase().replace(/\b\w/g, l => l.toUpperCase());
    if (!cities[city]) {
      cities[city] = [];
    }
    cities[city].push(record);
  });
  
  // Calculate summary for each city
  const citySummaries = [];
  const allCities = Object.keys(cities).sort();
  
  // Overall summary
  const overallSummary = calculateCitySummary('Summary Total (All Cities)', records);
  citySummaries.push(overallSummary);
  
  // Individual city summaries
  allCities.forEach(city => {
    const summary = calculateCitySummary(city, cities[city]);
    citySummaries.push(summary);
  });
  
  if (format === 'csv') {
    downloadCSV_CitySummary(citySummaries, '710_Sales_City_Summary');
  } else if (format === 'xlsx') {
    await downloadXLSX_CitySummary(citySummaries, '710_Sales_City_Summary');
  } else if (format === 'pdf') {
    downloadPDF_CitySummary(citySummaries, '710_Sales_City_Summary');
  }
}

// Helper: Calculate summary statistics for a group of records
function calculateCitySummary(cityName, records) {
  const summary = {
    city: cityName,
    total: records.length,
    byStatus: {} // Data broken down by sale status
  };
  
  // Define standard status keys
  const statusKeys = ['pre nos', 'eligibility being processed', 'in escrow', 'closed', 'unknown'];
  
  // Define standard tenant status keys (always show these)
  const standardTenantStatuses = ['NOS', 'Sales Agreement Signed', 'Scheduled for Future CTC', 'Approved by CTC'];
  
  // Initialize each status
  statusKeys.forEach(statusKey => {
    summary.byStatus[statusKey] = {
      count: 0,
      propertyType: { MFR_SFR: 0, NonRes: 0 },
      saleType: { FMV: 0, HRE: 0, ASP: 0 },
      repairs: { Pending: 0, InConst: 0, Complete: 0 },
      tenantStatus: {}
    };
    // Initialize all tenant statuses to 0
    standardTenantStatuses.forEach(ts => {
      summary.byStatus[statusKey].tenantStatus[ts] = 0;
    });
  });
  
  // Also track overall totals
  summary.totals = {
    count: records.length,
    propertyType: { MFR_SFR: 0, NonRes: 0 },
    saleType: { FMV: 0, HRE: 0, ASP: 0 },
    repairs: { Pending: 0, InConst: 0, Complete: 0 },
    tenantStatus: {}
  };
  // Initialize all tenant statuses to 0 in totals
  standardTenantStatuses.forEach(ts => {
    summary.totals.tenantStatus[ts] = 0;
  });
  
  records.forEach(record => {
    // Determine sale status
    const statusKey = classifyStatus(getRecordValue(record, 'Record Status'));

    const statusData = summary.byStatus[statusKey];
    statusData.count++;
    
    // Property Type - check Residence field
    const residence = String(record['Residence'] || record.residence || record['Property Type'] || record.propertyType || '').toLowerCase();
    if (residence.includes('mfr') || residence.includes('sfr')) {
      statusData.propertyType.MFR_SFR++;
      summary.totals.propertyType.MFR_SFR++;
    } else if (residence.trim() !== '') {
      // Anything that's not MFR/SFR is NonRes (only if field has a value)
      statusData.propertyType.NonRes++;
      summary.totals.propertyType.NonRes++;
    }
    
    // Sale Type
    const eligibility = String(getRecordValue(record, 'Eligibility') || '').toLowerCase();
    if (eligibility === 'fmv') {
      statusData.saleType.FMV++;
      summary.totals.saleType.FMV++;
    } else if (eligibility === 'hre') {
      statusData.saleType.HRE++;
      summary.totals.saleType.HRE++;
    } else if (eligibility === 'asp') {
      statusData.saleType.ASP++;
      summary.totals.saleType.ASP++;
    }
    
    // Repairs (ASP only)
    if (eligibility === 'asp') {
      const repairStatus = calculateRepairStatus(record);
      if (repairStatus === 'Pending') {
        statusData.repairs.Pending++;
        summary.totals.repairs.Pending++;
      } else if (repairStatus === 'In Construction') {
        statusData.repairs.InConst++;
        summary.totals.repairs.InConst++;
      } else if (repairStatus === 'Complete') {
        statusData.repairs.Complete++;
        summary.totals.repairs.Complete++;
      }
    }
    
    // Tenant Status - based on date fields (check all possible field name variations)
    const getFieldValue = (record, fieldNames) => {
      for (const name of fieldNames) {
        const value = getRecordValue(record, name);
        if (value != null && String(value).trim()) return String(value).trim();
      }
      return '';
    };

    const offerMadeDate = getFieldValue(record, ['Offer Made Date', 'offerMadeDate', 'Offer Made', 'offer made date', 'offer made']);
    const saleDate = getFieldValue(record, ['Sale Date', 'saleDate', 'sale date']);
    const ctcScheduled = getFieldValue(record, ['CTC Scheduled', 'ctcScheduled', 'Scheduled for Future CTC', 'ctc scheduled']);
    const ctcApproved = getFieldValue(record, ['CTC Approved', 'ctcApproved', 'Approved by CTC', 'ctc approved']);
    
    if (ctcApproved) {
      const key = 'Approved by CTC';
      statusData.tenantStatus[key]++;
      summary.totals.tenantStatus[key]++;
    } else if (ctcScheduled) {
      const key = 'Scheduled for Future CTC';
      statusData.tenantStatus[key]++;
      summary.totals.tenantStatus[key]++;
    } else if (saleDate) {
      const key = 'Sales Agreement Signed';
      statusData.tenantStatus[key]++;
      summary.totals.tenantStatus[key]++;
    } else if (offerMadeDate) {
      const key = 'NOS';
      statusData.tenantStatus[key]++;
      summary.totals.tenantStatus[key]++;
    }
  });
  
  return summary;
}

// 3. Full Report - All parcels with summary at bottom
async function exportFullReport(records, format) {

  
  // Use all fields from state.allFields
  const detailFields = state.allFields.map(f => f.key);
  
  const data = [];
  
  // Header
  const headers = state.allFields.map(f => f.label);
  data.push(headers);
  
  // Detail rows
  records.forEach(record => {
    const row = detailFields.map(field => {
      const value = getRecordValue(record, field);
      const rawValue = value !== undefined && value !== null ? String(value) : '';
      return formatExportValue(rawValue, field);
    });
    data.push(row);
  });
  
  // Summary section (grouped by city)
  const cities = {};
  records.forEach(record => {
    const city = String(record.City || record.city || 'Unknown');
    if (!cities[city]) {
      cities[city] = [];
    }
    cities[city].push(record);
  });
  
  const citySummaries = [];
  const allCities = Object.keys(cities).sort();
  
  allCities.forEach(city => {
    const summary = calculateCitySummary(city, cities[city]);
    citySummaries.push(summary);
  });
  
  // Calculate total sales value
  const totalSales = records.reduce((sum, record) => {
    const value = parseFloat(String(record['Calculated Value'] || record['calculatedValue'] || record['Appraised Value'] || record['appraisedValue'] || '0').replace(/[^0-9.-]/g, ''));
    return sum + (isNaN(value) ? 0 : value);
  }, 0);

  
  if (format === 'csv') {

    downloadCSV_FullReport(data, citySummaries, totalSales, '710_Sales_Full_Report');
  } else if (format === 'xlsx') {

    
    // Find Buyer Name column index
    const buyerNameIndex = detailFields.findIndex(f => 
      f === 'Buyer Name' || f === 'buyerName' || f.toLowerCase() === 'buyer name'
    );
    
    // Expand rows for multiple buyers if Buyer Name column exists
    const expandedData = buyerNameIndex >= 0 
      ? expandRowsForMultipleBuyers(data, buyerNameIndex)
      : data;
    
    await downloadXLSX_FullReport(expandedData, citySummaries, totalSales, '710_Sales_Full_Report');
  } else if (format === 'pdf') {

    downloadPDF_FullReport(data, citySummaries, totalSales, '710_Sales_Full_Report');
  }

}

// ============================================================================
// EXPORT HELPERS - CSV
// ============================================================================

function csvCell(value) {
  let str = String(value == null ? '' : value);
  if (/^[\s]*[=+@-]/.test(str) && !/^-?\d+(\.\d+)?$/.test(str.trim())) str = "'" + str;
  return /[,"\r\n]/.test(str) ? '"' + str.replace(/"/g, '""') + '"' : str;
}
function downloadCSV(data, filename) {
  downloadFile(data.map(row => row.map(csvCell).join(',')).join('\r\n'), filename + '.csv', 'text/csv');
}

function downloadCSV_CitySummary(summaries, filename) {
  const lines = [];
  lines.push('710 Sales Report - City Summary');
  lines.push('Generated: ' + new Date().toLocaleDateString());
  lines.push('');
  
  summaries.forEach(summary => {
    lines.push(csvCell(summary.city));
    lines.push('');
    
    // Headers
    lines.push('sale status,,Property Type,,Sale Type,,,Repairs (ASP),,,Tenants in Escrow Status,');
    lines.push(',,,MFR/SFR,Non Res,FMV,HRE,ASP,Pending,In Const,Complete,Name,Count');
    
    // Data rows
    const statusOrder = ['Totals', 'pre nos', 'eligibility being processed', 'in escrow', 'closed', 'unknown'];
    const tenantStatuses = ['NOS', 'Sales Agreement Signed', 'Scheduled for Future CTC', 'Approved by CTC'];
    
    for (let i = 0; i < Math.max(statusOrder.length, tenantStatuses.length); i++) {
      const row = [];
      
      // Sale status section
      if (i < statusOrder.length) {
        const statusKey = statusOrder[i];
        const isTotal = statusKey === 'Totals';
        const statusData = isTotal ? summary.totals : summary.byStatus[statusKey];
        
        row.push(statusKey);
        row.push(isTotal ? summary.total : (statusData.count || 0));
        row.push(statusData.propertyType.MFR_SFR || 0);
        row.push(statusData.propertyType.NonRes || 0);
        row.push(statusData.saleType.FMV || 0);
        row.push(statusData.saleType.HRE || 0);
        row.push(statusData.saleType.ASP || 0);
        row.push(statusData.repairs.Pending || 0);
        row.push(statusData.repairs.InConst || 0);
        row.push(statusData.repairs.Complete || 0);
      } else {
        row.push('', '', '', '', '', '', '', '', '', '');
      }
      
      // Tenant status section
      if (i < tenantStatuses.length) {
        const tenantKey = tenantStatuses[i];
        const tenantCount = summary.totals.tenantStatus[tenantKey] || 0;
        row.push(tenantKey);
        row.push(tenantCount);
      }
      
      lines.push(row.map(csvCell).join(','));
    }
    
    lines.push('');
  });
  
  downloadFile(lines.join('\n'), filename + '.csv', 'text/csv');
}

function downloadCSV_FullReport(detailData, summaries, totalSales, filename) {
  const lines = [];
  lines.push('710 Sales Report - Full Report');
  lines.push('Generated: ' + new Date().toLocaleDateString());
  lines.push('');
  lines.push('PARCEL DETAILS');
  lines.push('');
  
  // Add detail data
  detailData.forEach(row => {
    lines.push(row.map(csvCell).join(','));
  });
  
  lines.push('');
  lines.push('');
  lines.push('SUMMARY BY CITY');
  lines.push('');
  
  // Add summary
  summaries.forEach(summary => {
    lines.push(csvCell(summary.city));
    lines.push(`Total Records: ${summary.total}`);
    lines.push(`Sale Types - FMV: ${summary.totals.saleType.FMV}, HRE: ${summary.totals.saleType.HRE}, ASP: ${summary.totals.saleType.ASP}`);
    lines.push(`Repairs - Pending: ${summary.totals.repairs.Pending}, In Construction: ${summary.totals.repairs.InConst}, Complete: ${summary.totals.repairs.Complete}`);
    lines.push('');
  });
  
  lines.push('');
  lines.push('TOTAL SALES VALUE');
  lines.push(`$${Math.round(totalSales).toLocaleString()}`);
  
  downloadFile(lines.join('\n'), filename + '.csv', 'text/csv');
}

// ============================================================================
// EXPORT HELPERS - XLSX (using ExcelJS)
// ============================================================================

async function downloadXLSX(data, filename, sheetName) {
  if (typeof ExcelJS === 'undefined') {
    throw new Error('Excel export is unavailable. Reload the app or choose CSV.');
  }

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName || 'Data');
  
  // Add data
  worksheet.addRows(data);
  
  // Style header row (green background, white text, bold)
  const headerRow = worksheet.getRow(1);
  headerRow.height = 25;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF059669' } // Green
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    };
  });
  
  // Auto-size columns
  worksheet.columns.forEach((column, idx) => {
    let maxLength = 10;
    column.eachCell({ includeEmpty: false }, (cell) => {
      const cellLength = cell.value ? cell.value.toString().length : 10;
      maxLength = Math.max(maxLength, cellLength);
    });
    column.width = Math.min(maxLength + 2, 50);
  });
  
  // Style data rows with alternating colors and conditional formatting
  for (let i = 2; i <= worksheet.rowCount; i++) {
    const row = worksheet.getRow(i);
    const isEven = i % 2 === 0;
    
    row.eachCell((cell, colNumber) => {
      const value = cell.value ? cell.value.toString().toLowerCase() : '';
      
      // Base style - alternating rows
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isEven ? 'FFF0F9FF' : 'FFFFFFFF' } // Light blue alternating
      };
      
      // Conditional color coding based on values
      if (value.includes('complete') || value.includes('closed') || value.includes('approved')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFD1FAE5' } // Light green
        };
        cell.font = { color: { argb: 'FF065F46' }, bold: true }; // Dark green text
      } else if (value.includes('pending') || value.includes('pre nos')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFEF3C7' } // Light yellow
        };
        cell.font = { color: { argb: 'FF92400E' } }; // Dark yellow text
      } else if (value.includes('in escrow') || value.includes('in construction')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFDBEAFE' } // Light blue
        };
        cell.font = { color: { argb: 'FF1E40AF' } }; // Dark blue text
      } else if (value.includes('processing') || value.includes('eligibility')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE0E7FF' } // Light indigo
        };
        cell.font = { color: { argb: 'FF3730A3' } }; // Dark indigo text
      }
      
      cell.alignment = { vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } }
      };
    });
  }
  
  // Add autofilter
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: data[0].length }
  };
  
  // Freeze header row
  worksheet.views = [
    { state: 'frozen', xSplit: 0, ySplit: 1 }
  ];
  
  // Generate Excel file
  const buffer = await workbook.xlsx.writeBuffer();
  const base64 = arrayBufferToBase64(buffer);
  downloadFile(base64, filename + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

async function downloadXLSX_CitySummary(summaries, filename) {
  if (typeof ExcelJS === 'undefined') {
    throw new Error('Excel export is unavailable. Reload the app or choose CSV.');
  }
  
  try {

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('710 Sales Report');
    
    let currentRow = 1;
    
    // Main title
    worksheet.mergeCells(`A${currentRow}:R${currentRow}`);
    const mainTitle = worksheet.getCell(`A${currentRow}`);
    mainTitle.value = '710 Sales Report';
    mainTitle.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
    mainTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
    mainTitle.alignment = { vertical: 'middle', horizontal: 'center' };
    worksheet.getRow(currentRow).height = 30;
    currentRow += 2;
    
    summaries.forEach((summary, idx) => {
      // City header row
      worksheet.mergeCells(`A${currentRow}:R${currentRow}`);
      const cityHeader = worksheet.getCell(`A${currentRow}`);
      cityHeader.value = summary.city;
      cityHeader.font = { bold: true, size: 14, color: { argb: 'FF000000' } };
      cityHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD3D3D3' } };
      cityHeader.alignment = { vertical: 'middle', horizontal: 'center' };
      worksheet.getRow(currentRow).height = 25;
      currentRow++;
      
      // Column headers - Row 1: Main categories
      const headerRow1 = currentRow;
      worksheet.getCell(`A${headerRow1}`).value = 'sale status';
      worksheet.getCell(`B${headerRow1}`).value = '';
      worksheet.mergeCells(`C${headerRow1}:D${headerRow1}`);
      worksheet.getCell(`C${headerRow1}`).value = 'Property Type';
      worksheet.mergeCells(`E${headerRow1}:G${headerRow1}`);
      worksheet.getCell(`E${headerRow1}`).value = 'Sale Type';
      worksheet.mergeCells(`H${headerRow1}:J${headerRow1}`);
      worksheet.getCell(`H${headerRow1}`).value = 'Repairs (ASP)';
      worksheet.mergeCells(`K${headerRow1}:L${headerRow1}`);
      worksheet.getCell(`K${headerRow1}`).value = 'Tenants in Escrow Status';
      
      // Style header row 1
      ['A', 'B', 'C', 'E', 'H', 'K'].forEach((col, i) => {
        const cell = worksheet.getCell(`${col}${headerRow1}`);
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
        // Different colors per section
        const colors = ['FFB0B0B0', 'FFB0B0B0', 'FFFF6B9D', 'FFBD10E0', 'FFFFA500', 'FF4169E1'];
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colors[i] } };
      });
      currentRow++;
      
      // Column headers - Row 2: Sub-categories
      const headerRow2 = currentRow;
      worksheet.getCell(`A${headerRow2}`).value = '';
      worksheet.getCell(`B${headerRow2}`).value = '';
      worksheet.getCell(`C${headerRow2}`).value = 'MFR/SFR';
      worksheet.getCell(`D${headerRow2}`).value = 'Non Res';
      worksheet.getCell(`E${headerRow2}`).value = 'FMV';
      worksheet.getCell(`F${headerRow2}`).value = 'HRE';
      worksheet.getCell(`G${headerRow2}`).value = 'ASP';
      worksheet.getCell(`H${headerRow2}`).value = 'Pending';
      worksheet.getCell(`I${headerRow2}`).value = 'In Const';
      worksheet.getCell(`J${headerRow2}`).value = 'Complete';
      worksheet.getCell(`K${headerRow2}`).value = 'Name';
      worksheet.getCell(`L${headerRow2}`).value = 'Count';
      
      // Style header row 2
      for (let col = 65; col <= 76; col++) { // A to L
        const colLetter = String.fromCharCode(col);
        const cell = worksheet.getCell(`${colLetter}${headerRow2}`);
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
        // Inherit colors from sections
        let color = 'FFB0B0B0';
        if (col >= 67 && col <= 68) color = 'FFFF6B9D'; // C-D: Property Type
        else if (col >= 69 && col <= 71) color = 'FFBD10E0'; // E-G: Sale Type
        else if (col >= 72 && col <= 74) color = 'FFFFA500'; // H-J: Repairs
        else if (col >= 75) color = 'FF4169E1'; // K+: Tenants
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
      }
      currentRow++;
      
      // Data rows - Totals first, then each sale status
      const statusOrder = ['Totals', 'pre nos', 'eligibility being processed', 'in escrow', 'closed', 'unknown'];
      const tenantStatuses = ['NOS', 'Sales Agreement Signed', 'Scheduled for Future CTC', 'Approved by CTC'];
      
      let maxRows = Math.max(statusOrder.length, tenantStatuses.length);
      
      for (let i = 0; i < maxRows; i++) {
        const rowNum = currentRow + i;
        
        // Sale status section (columns A-J) - always show all rows
        if (i < statusOrder.length) {
          const statusKey = statusOrder[i];
          const isTotal = statusKey === 'Totals';
          const statusData = isTotal ? summary.totals : summary.byStatus[statusKey];
          
          worksheet.getCell(`A${rowNum}`).value = statusKey;
          worksheet.getCell(`B${rowNum}`).value = isTotal ? summary.total : (statusData.count || 0);
          worksheet.getCell(`C${rowNum}`).value = statusData.propertyType.MFR_SFR || 0;
          worksheet.getCell(`D${rowNum}`).value = statusData.propertyType.NonRes || 0;
          worksheet.getCell(`E${rowNum}`).value = statusData.saleType.FMV || 0;
          worksheet.getCell(`F${rowNum}`).value = statusData.saleType.HRE || 0;
          worksheet.getCell(`G${rowNum}`).value = statusData.saleType.ASP || 0;
          worksheet.getCell(`H${rowNum}`).value = statusData.repairs.Pending || 0;
          worksheet.getCell(`I${rowNum}`).value = statusData.repairs.InConst || 0;
          worksheet.getCell(`J${rowNum}`).value = statusData.repairs.Complete || 0;
          
          // Style the sale status cells
          for (let col = 65; col <= 74; col++) { // A to J
            const cell = worksheet.getCell(`${String.fromCharCode(col)}${rowNum}`);
            if (isTotal) {
              cell.font = { bold: true };
            }
            cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
            cell.alignment = { horizontal: 'center' };
          }
        }
        
        // Tenant status section (columns K-L)
        if (i < tenantStatuses.length) {
          const tenantKey = tenantStatuses[i];
          const tenantCount = summary.totals.tenantStatus[tenantKey] || 0;
          
          worksheet.getCell(`K${rowNum}`).value = tenantKey;
          worksheet.getCell(`L${rowNum}`).value = tenantCount;
          
          // Style tenant cells
          ['K', 'L'].forEach(col => {
            const cell = worksheet.getCell(`${col}${rowNum}`);
            cell.border = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };
            cell.alignment = { horizontal: 'center' };
          });
        }
      }
      
      currentRow += maxRows;
      
      currentRow += 1; // Space between cities
    });
    
    // Set column widths
    worksheet.getColumn(1).width = 28; // sale status
    worksheet.getColumn(2).width = 10; // count
    worksheet.getColumn(3).width = 12; // MFR/SFR
    worksheet.getColumn(4).width = 12; // Non Res
    worksheet.getColumn(5).width = 10; // FMV
    worksheet.getColumn(6).width = 10; // HRE
    worksheet.getColumn(7).width = 10; // ASP
    worksheet.getColumn(8).width = 12; // Pending
    worksheet.getColumn(9).width = 12; // In Const
    worksheet.getColumn(10).width = 12; // Complete
    worksheet.getColumn(11).width = 28; // Tenant Name
    worksheet.getColumn(12).width = 10; // Tenant Count
  
  // Generate Excel file
  const buffer = await workbook.xlsx.writeBuffer();
  const base64 = arrayBufferToBase64(buffer);
  downloadFile(base64, filename + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  
  } catch (err) {
    console.error('Error in downloadXLSX_CitySummary:', err);
    throw err;
    throw err;
  }
}

// Helper function to style section headers (green background)
function styleSectionHeader(worksheet, rowNum, colCount) {
  const row = worksheet.getRow(rowNum);
  row.height = 25;
  for (let col = 1; col <= colCount; col++) {
    const cell = row.getCell(col);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF10B981' } // Green
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    };
  }
}

// Helper function to style data rows with conditional coloring
function styleDataRow(worksheet, rowNum, colCount, statusValue = '') {
  const row = worksheet.getRow(rowNum);
  const status = statusValue.toLowerCase();
  
  // Determine color based on status
  let bgColor = 'FFFFFFFF'; // White default
  let textColor = 'FF000000'; // Black default
  
  if (status.includes('complete') || status.includes('closed') || status.includes('approved')) {
    bgColor = 'FFD1FAE5'; // Light green
    textColor = 'FF065F46'; // Dark green
  } else if (status.includes('pending') || status.includes('pre nos')) {
    bgColor = 'FFFEF3C7'; // Light yellow
    textColor = 'FF92400E'; // Dark yellow
  } else if (status.includes('in escrow') || status.includes('in construction')) {
    bgColor = 'FFDBEAFE'; // Light blue
    textColor = 'FF1E40AF'; // Dark blue
  } else if (status.includes('processing') || status.includes('eligibility')) {
    bgColor = 'FFE0E7FF'; // Light indigo
    textColor = 'FF3730A3'; // Dark indigo
  }
  
  for (let col = 1; col <= colCount; col++) {
    const cell = row.getCell(col);
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: bgColor }
    };
    if (status && col === 1) { // Apply colored text to status column
      cell.font = { color: { argb: textColor }, bold: true };
    }
    cell.alignment = { vertical: 'middle', horizontal: col > 1 ? 'center' : 'left' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      right: { style: 'thin', color: { argb: 'FFE5E7EB' } }
    };
  }
}

async function downloadXLSX_FullReport(detailData, summaries, totalSales, filename) {
  if (typeof ExcelJS === 'undefined') {
    throw new Error('Excel export is unavailable. Reload the app or choose CSV.');
  }

  const workbook = new ExcelJS.Workbook();
  
  // Detail sheet
  const detailSheet = workbook.addWorksheet('Parcel Details');
  
  // Add total sales summary at top (will be in frozen pane)
  const totalSummaryRow = detailSheet.addRow(['TOTAL SALES VALUE:', '$' + Math.round(totalSales).toLocaleString()]);
  totalSummaryRow.height = 30;
  totalSummaryRow.getCell(1).font = { bold: true, size: 13, color: { argb: 'FF059669' } };
  totalSummaryRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
  totalSummaryRow.getCell(2).font = { bold: true, size: 13, color: { argb: 'FF059669' } };
  totalSummaryRow.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
  totalSummaryRow.getCell(2).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFD1FAE5' }
  };
  
  // Add empty row for spacing
  detailSheet.addRow([]);
  
  // Add detail data
  detailSheet.addRows(detailData);
  
  // Style header (green) - now at row 3
  const detailHeader = detailSheet.getRow(3);
  detailHeader.height = 25;
  detailHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF059669' } // Green
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    };
  });
  
  // Style data rows with conditional coloring (start from row 4, skipping total summary and header)
  for (let i = 4; i <= detailSheet.rowCount; i++) {
    const row = detailSheet.getRow(i);
    const isEven = i % 2 === 0;
    
    row.eachCell((cell) => {
      const value = cell.value ? cell.value.toString().toLowerCase() : '';
      
      // Conditional color coding
      if (value.includes('complete') || value.includes('closed') || value.includes('approved')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFD1FAE5' } // Light green
        };
        cell.font = { color: { argb: 'FF065F46' }, bold: true };
      } else if (value.includes('pending') || value.includes('pre nos')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFEF3C7' } // Light yellow
        };
        cell.font = { color: { argb: 'FF92400E' } };
      } else if (value.includes('in escrow') || value.includes('in construction')) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFDBEAFE' } // Light blue
        };
        cell.font = { color: { argb: 'FF1E40AF' } };
      } else {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isEven ? 'FFECFDF5' : 'FFFFFFFF' }
        };
      }
      
      cell.alignment = { vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } }
      };
    });
  }
  
  // Add total sales at bottom
  const totalRow = detailSheet.addRow([]);
  totalRow.height = 30;
  const totalLabelCell = totalRow.getCell(1);
  totalLabelCell.value = 'TOTAL SALES VALUE:';
  totalLabelCell.font = { bold: true, size: 12 };
  totalLabelCell.alignment = { horizontal: 'right', vertical: 'middle' };
  
  const totalValueCell = totalRow.getCell(2);
  totalValueCell.value = '$' + Math.round(totalSales).toLocaleString();
  totalValueCell.font = { bold: true, size: 12, color: { argb: 'FF059669' } };
  totalValueCell.alignment = { horizontal: 'left', vertical: 'middle' };
  totalValueCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFD1FAE5' }
  };
  
  // Auto-size columns
  detailSheet.columns.forEach((column) => {
    let maxLength = 10;
    column.eachCell({ includeEmpty: false }, (cell) => {
      const cellLength = cell.value ? cell.value.toString().length : 10;
      maxLength = Math.max(maxLength, cellLength);
    });
    column.width = Math.min(maxLength + 2, 40);
  });
  
  // Add autofilter and freeze (freeze top 3 rows: total summary + blank + header)
  detailSheet.autoFilter = {
    from: { row: 3, column: 1 },
    to: { row: 3, column: detailData[0].length }
  };
  detailSheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 3 }];
  
  // Summary sheet
  const summarySheet = workbook.addWorksheet('Summary');
  const summaryData = [
    ['City', 'Total', 'FMV', 'HRE', 'ASP', 'Pending', 'In Const', 'Complete']
  ];
  
  summaries.forEach(summary => {
    summaryData.push([
      summary.city,
      summary.total,
      summary.totals.saleType.FMV,
      summary.totals.saleType.HRE,
      summary.totals.saleType.ASP,
      summary.totals.repairs.Pending,
      summary.totals.repairs.InConst,
      summary.totals.repairs.Complete
    ]);
  });
  
  summarySheet.addRows(summaryData);
  
  // Style header (green)
  const summaryHeader = summarySheet.getRow(1);
  summaryHeader.height = 25;
  summaryHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF10B981' } // Green
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } }
    };
  });
  
  // Style data rows
  for (let i = 2; i <= summarySheet.rowCount; i++) {
    const row = summarySheet.getRow(i);
    const isEven = i % 2 === 0;
    
    row.eachCell((cell, colNumber) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isEven ? 'FFF0F9FF' : 'FFFFFFFF' }
      };
      cell.alignment = { vertical: 'middle', horizontal: colNumber === 1 ? 'left' : 'center' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } }
      };
    });
  }
  
  // Set column widths
  summarySheet.getColumn(1).width = 20;
  for (let i = 2; i <= 8; i++) {
    summarySheet.getColumn(i).width = 12;
  }
  
  // Add autofilter and freeze
  summarySheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: 8 }
  };
  summarySheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];
  
  // Generate Excel file
  const buffer = await workbook.xlsx.writeBuffer();
  const base64 = arrayBufferToBase64(buffer);
  downloadFile(base64, filename + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

// Helper function to convert ArrayBuffer to Base64
function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// ============================================================================
// EXPORT HELPERS - PDF (using jsPDF)
// ============================================================================

function downloadPDF_Data() { throw new Error('PDF export is not available. Choose Excel or CSV.'); }

function downloadPDF_CitySummary() { throw new Error('PDF export is not available. Choose Excel or CSV.'); }

function downloadPDF_FullReport() { throw new Error('PDF export is not available. Choose Excel or CSV.'); }

// ============================================================================
// DOWNLOAD HELPER - FileMaker WebViewer Compatible
// ============================================================================

function downloadFile(content, filename, mimeType) {

  
  // Check if we're in FileMaker WebViewer
  if (typeof window.FileMaker !== 'undefined') {

    // Use FileMaker to handle the export
    exportViaFileMaker(content, filename, mimeType);
  } else {

    // Standard browser download (fallback for testing in regular browser)
    try {
      let blob;
      
      // For XLSX files, content is already base64 encoded binary
      if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
        // Decode base64 to binary
        const binary = atob(content);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        blob = new Blob([bytes], { type: mimeType });
      } else {
        // For CSV and other text formats
        blob = new Blob([content], { type: mimeType });
      }
      
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Download failed:', err);
      throw err;
    }
  }
}

function exportViaFileMaker(content, filename, mimeType) {
  // Prepare payload for FileMaker
  let contentBase64;
  
  // For XLSX files, content is already base64
  if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    contentBase64 = content; // Already base64
  } else {
    // For CSV and text, encode to base64
    contentBase64 = btoa(unescape(encodeURIComponent(content)));
  }
  
  const payload = {
    action: 'export',
    filename: filename,
    mimeType: mimeType,
    contentBase64: contentBase64
  };
  
  // Call FileMaker script to handle the export
  const scriptName = 'WEB - Export File';
  const parameter = JSON.stringify(payload);

  
  try {
    if (!callFileMakerScript(scriptName, parameter)) throw new Error('FileMaker export bridge is unavailable.');
    showNotice(reportAPI.RobertiReportBridge ? 'Report downloaded.' : 'Export sent to FileMaker. Complete the save dialog there.');
  } catch (err) {
    console.error('FileMaker export error:', err);
    throw err;
  }
}


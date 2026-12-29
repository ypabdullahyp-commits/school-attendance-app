const STORAGE = {
  students: "attendance_students",
  records: "attendance_records",
};

const $ = (id) => document.getElementById(id);

let students = loadJson(STORAGE.students, []);
let records = loadJson(STORAGE.records, {});
let currentIndex = 0;
let todayRecord = [];

function loadJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function dateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function escapeCsv(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function hideAllViews() {
  ["setupView", "attendanceView", "completeView", "reviewView"].forEach((id) => {
    $(id).hidden = true;
  });
}

function initialize() {
  $("todayDate").textContent = formatDate();
  const key = dateKey();
  todayRecord = records[key] ?? [];

  if (!students.length) {
    showSetup();
  } else if (todayRecord.length >= students.length) {
    showComplete();
  } else {
    currentIndex = todayRecord.length;
    showAttendance();
  }
  renderStudentPreview();
  registerServiceWorker();
}

function showSetup() {
  hideAllViews();
  $("setupView").hidden = false;
  $("startButton").disabled = students.length === 0;
  renderStudentPreview();
}

function showAttendance() {
  hideAllViews();
  $("attendanceView").hidden = false;
  if (currentIndex >= students.length) {
    finishAttendance();
    return;
  }
  const name = students[currentIndex];
  $("currentName").textContent = name;
  $("studentAvatar").textContent = name.trim().charAt(0).toUpperCase() || "?";
  updateProgress();
  $("undoButton").disabled = todayRecord.length === 0;
}

function updateProgress() {
  const total = students.length;
  const marked = todayRecord.length;
  const percent = total ? Math.round((marked / total) * 100) : 0;
  $("progressText").textContent = `${marked + 1} of ${total}`;
  $("progressPercent").textContent = `${percent}%`;
  $("progressBar").style.width = `${percent}%`;
  $("presentCount").textContent = todayRecord.filter((item) => item.status === "Present").length;
  $("absentCount").textContent = todayRecord.filter((item) => item.status === "Absent").length;
}

function markStatus(status) {
  if (currentIndex >= students.length) return;
  todayRecord.push({ name: students[currentIndex], status });
  records[dateKey()] = todayRecord;
  saveJson(STORAGE.records, records);
  currentIndex += 1;
  if (currentIndex >= students.length) finishAttendance();
  else showAttendance();
}

function finishAttendance() {
  hideAllViews();
  $("completeView").hidden = false;
  $("completeDate").textContent = formatDate();
  $("completePresent").textContent = todayRecord.filter((item) => item.status === "Present").length;
  $("completeAbsent").textContent = todayRecord.filter((item) => item.status === "Absent").length;
}

function showComplete() {
  finishAttendance();
}

function undoLast() {
  if (!todayRecord.length) return;
  todayRecord.pop();
  records[dateKey()] = todayRecord;
  saveJson(STORAGE.records, records);
  currentIndex = todayRecord.length;
  showAttendance();
}

function renderStudentPreview() {
  const list = $("studentPreview");
  list.innerHTML = "";
  students.forEach((name, index) => {
    const item = document.createElement("li");
    const text = document.createElement("span");
    text.textContent = name;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${name}`);
    remove.addEventListener("click", () => {
      students.splice(index, 1);
      saveJson(STORAGE.students, students);
      renderStudentPreview();
      $("startButton").disabled = students.length === 0;
    });
    item.append(text, remove);
    list.appendChild(item);
  });
}

function showReview() {
  hideAllViews();
  $("reviewView").hidden = false;
  const list = $("attendanceList");
  list.innerHTML = "";
  todayRecord.forEach((item) => {
    const li = document.createElement("li");
    li.innerHTML = `
      <span class="mini-avatar">${item.name.trim().charAt(0).toUpperCase() || "?"}</span>
      <strong>${escapeHtml(item.name)}</strong>
      <span class="status ${item.status.toLowerCase()}">${item.status}</span>
    `;
    list.appendChild(li);
  });
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function exportCsv() {
  const rows = [["Date", "Student", "Status"], ...todayRecord.map((item) => [dateKey(), item.name, item.status])];
  const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `attendance-${dateKey()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function downloadPdf() {
  if (!todayRecord.length) return;

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 14;
  const presentCount = todayRecord.filter((item) => item.status === "Present").length;
  const absentCount = todayRecord.filter((item) => item.status === "Absent").length;

  pdf.setFillColor(31, 111, 120);
  pdf.roundedRect(margin, 12, pageWidth - margin * 2, 28, 3, 3, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.text("DAILY ATTENDANCE REPORT", margin + 8, 24);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(formatDate(), margin + 8, 33);

  pdf.setTextColor(24, 49, 53);
  pdf.setFontSize(10);
  pdf.setFont("helvetica", "bold");
  pdf.text("SUMMARY", margin, 52);

  const cardY = 56;
  const cardWidth = (pageWidth - margin * 2 - 8) / 3;
  [
    ["TOTAL STUDENTS", todayRecord.length, [236, 242, 240]],
    ["PRESENT", presentCount, [217, 238, 229]],
    ["ABSENT", absentCount, [248, 225, 222]],
  ].forEach(([label, value, color], index) => {
    const x = margin + index * (cardWidth + 4);
    pdf.setFillColor(...color);
    pdf.roundedRect(x, cardY, cardWidth, 22, 2, 2, "F");
    pdf.setFontSize(8);
    pdf.setTextColor(113, 129, 132);
    pdf.text(label, x + 4, cardY + 7);
    pdf.setFontSize(16);
    pdf.setTextColor(24, 49, 53);
    pdf.text(String(value), x + 4, cardY + 17);
  });

  const tableTop = 88;
  const rowHeight = 10;
  const numberWidth = 16;
  const nameWidth = 112;
  const statusWidth = pageWidth - margin * 2 - numberWidth - nameWidth;

  pdf.setFillColor(31, 111, 120);
  pdf.rect(margin, tableTop, pageWidth - margin * 2, 10, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("NO.", margin + 4, tableTop + 6.5);
  pdf.text("STUDENT NAME", margin + numberWidth + 4, tableTop + 6.5);
  pdf.text("STATUS", margin + numberWidth + nameWidth + 4, tableTop + 6.5);

  let y = tableTop + 10;
  todayRecord.forEach((item, index) => {
    if (y + rowHeight > pageHeight - 18) {
      pdf.addPage();
      y = 16;
      pdf.setFillColor(31, 111, 120);
      pdf.rect(margin, y, pageWidth - margin * 2, 10, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      pdf.text("NO.", margin + 4, y + 6.5);
      pdf.text("STUDENT NAME", margin + numberWidth + 4, y + 6.5);
      pdf.text("STATUS", margin + numberWidth + nameWidth + 4, y + 6.5);
      y += 10;
    }

    pdf.setFillColor(index % 2 === 0 ? 248 : 240, index % 2 === 0 ? 250 : 244, index % 2 === 0 ? 249 : 243);
    pdf.rect(margin, y, pageWidth - margin * 2, rowHeight, "F");
    pdf.setDrawColor(218, 228, 226);
    pdf.rect(margin, y, pageWidth - margin * 2, rowHeight);
    pdf.line(margin + numberWidth, y, margin + numberWidth, y + rowHeight);
    pdf.line(margin + numberWidth + nameWidth, y, margin + numberWidth + nameWidth, y + rowHeight);

    pdf.setTextColor(24, 49, 53);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(String(index + 1), margin + 5, y + 6.5);
    pdf.text(item.name, margin + numberWidth + 4, y + 6.5);

    const status = item.status.toUpperCase();
    if (item.status === "Present") {
      pdf.setTextColor(39, 133, 111);
    } else {
      pdf.setTextColor(201, 107, 98);
    }
    pdf.setFont("helvetica", "bold");
    pdf.text(status, margin + numberWidth + nameWidth + 4, y + 6.5);
    y += rowHeight;
  });

  const totalPages = pdf.getNumberOfPages();
  for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
    pdf.setPage(pageNumber);
    const footerY = pageHeight - 10;
    pdf.setDrawColor(218, 228, 226);
    pdf.line(margin, footerY - 4, pageWidth - margin, footerY - 4);
    pdf.setTextColor(113, 129, 132);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.text("Generated by School Attendance", margin, footerY);
    pdf.text(`Page ${pageNumber} of ${totalPages}`, pageWidth - margin - 20, footerY);
  }

  pdf.save(`attendance-${dateKey()}.pdf`);
}

function closeMenu() {
  $("menuSheet").hidden = true;
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

$("studentForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("studentName");
  const name = input.value.trim().replace(/\s+/g, " ");
  if (!name) return;
  if (!students.some((student) => student.toLowerCase() === name.toLowerCase())) {
    students.push(name);
    saveJson(STORAGE.students, students);
  }
  input.value = "";
  renderStudentPreview();
  $("startButton").disabled = students.length === 0;
});

$("startButton").addEventListener("click", () => {
  todayRecord = [];
  records[dateKey()] = todayRecord;
  saveJson(STORAGE.records, records);
  currentIndex = 0;
  showAttendance();
});

$("presentButton").addEventListener("click", () => markStatus("Present"));
$("absentButton").addEventListener("click", () => markStatus("Absent"));
$("undoButton").addEventListener("click", undoLast);

$("reviewButton").addEventListener("click", showReview);
$("backButton").addEventListener("click", () => {
  const key = dateKey();
  if ((records[key] ?? []).length >= students.length) showComplete();
  else showAttendance();
});
$("exportButton").addEventListener("click", exportCsv);
$("pdfButton").addEventListener("click", downloadPdf);
$("completePdfButton").addEventListener("click", downloadPdf);

$("newDayButton").addEventListener("click", () => {
  todayRecord = [];
  records[dateKey()] = todayRecord;
  saveJson(STORAGE.records, records);
  currentIndex = 0;
  showAttendance();
});

$("historyButton").addEventListener("click", () => {
  if (!todayRecord.length) return;
  showReview();
});

$("menuButton").addEventListener("click", () => {
  $("menuSheet").hidden = false;
});
$("menuBackdrop").addEventListener("click", closeMenu);
$("closeMenuButton").addEventListener("click", closeMenu);
$("manageStudentsButton").addEventListener("click", () => {
  closeMenu();
  showSetup();
});
$("resetTodayButton").addEventListener("click", () => {
  closeMenu();
  todayRecord = [];
  records[dateKey()] = todayRecord;
  saveJson(STORAGE.records, records);
  currentIndex = 0;
  students.length ? showAttendance() : showSetup();
});

initialize();

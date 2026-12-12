"use strict";

const authSection = document.getElementById("authSection");
const dashboard = document.getElementById("dashboard");
const registerForm = document.getElementById("registerForm");
const loginForm = document.getElementById("loginForm");
const registerTab = document.getElementById("registerTab");
const loginTab = document.getElementById("loginTab");
const formTitle = document.getElementById("formTitle");
const message = document.getElementById("message");

const USERS_KEY = "kuUsers";
const SESSION_KEY = "kuCurrentUser";
const PASSWORD_ITERATIONS = 150000;

function showMessage(text, isSuccess = false) {
  message.textContent = text;
  message.classList.toggle("success", isSuccess);
}

function getUsers() {
  const savedUsers = localStorage.getItem(USERS_KEY);
  return savedUsers ? JSON.parse(savedUsers) : [];
}

function bytesToHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function derivePasswordHash(password, salt) {
  if (!globalThis.crypto?.subtle) {
    throw new Error("เบราว์เซอร์นี้ไม่รองรับ Web Crypto กรุณาเปิดผ่าน localhost หรือ HTTPS");
  }
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PASSWORD_ITERATIONS,
      hash: "SHA-256"
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

async function createPasswordRecord(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return {
    salt: bytesToHex(salt),
    passwordHash: await derivePasswordHash(password, salt)
  };
}

async function verifyPassword(password, user) {
  const salt = Uint8Array.from(
    user.salt.match(/.{2}/g) || [],
    (byte) => Number.parseInt(byte, 16)
  );
  if (salt.length !== 16 || typeof user.passwordHash !== "string") {
    return false;
  }
  return (await derivePasswordHash(password, salt)) === user.passwordHash;
}

function showRegister() {
  registerForm.classList.remove("hidden");
  loginForm.classList.add("hidden");
  registerTab.classList.add("active");
  loginTab.classList.remove("active");
  registerTab.setAttribute("aria-selected", "true");
  loginTab.setAttribute("aria-selected", "false");
  formTitle.textContent = "สมัครสมาชิก";
  showMessage("");
}

function showLogin() {
  loginForm.classList.remove("hidden");
  registerForm.classList.add("hidden");
  loginTab.classList.add("active");
  registerTab.classList.remove("active");
  loginTab.setAttribute("aria-selected", "true");
  registerTab.setAttribute("aria-selected", "false");
  formTitle.textContent = "เข้าสู่ระบบ";
  showMessage("");
}

function renderDashboard(account) {
  authSection.classList.add("hidden");
  dashboard.classList.remove("hidden");
  document.getElementById("userName").textContent = account.fullName;
  document.getElementById("dashboardRole").textContent = `ประเภทบัญชี: ${account.role}`;

  const content = document.getElementById("dashboardContent");
  const menusByRole = {
    "ผู้ประสานงาน": [
      "สร้างคำขอจองผู้ตัดสิน",
      "ค้นหาผู้ตัดสิน",
      "ตรวจสอบสถานะการจอง",
      "ประวัติการจอง"
    ],
    "ผู้ตัดสิน": [
      "ข้อมูลส่วนตัว",
      "จัดการตารางเวลาว่าง",
      "ตรวจสอบคำขอปฏิบัติงาน",
      "ประวัติการปฏิบัติงาน"
    ],
    "ผู้ดูแลระบบ": [
      "จัดการสมาชิก",
      "จัดการข้อมูลผู้ตัดสิน",
      "จัดการคำขอจอง",
      "รายงานสรุปการจอง"
    ]
  };
  const items = (menusByRole[account.role] || []).map((menu) => {
    const item = document.createElement("div");
    item.className = "dashboard-item";
    item.textContent = menu;
    return item;
  });
  content.replaceChildren(...items);
}

registerTab.addEventListener("click", showRegister);
loginTab.addEventListener("click", showLogin);

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(registerForm);
  const studentId = String(formData.get("studentId")).trim();
  const fullName = String(formData.get("fullName")).trim();
  const password = String(formData.get("password"));
  const role = String(formData.get("role"));

  try {
    const users = getUsers();
    if (users.some((user) => user.studentId === studentId)) {
      showMessage("รหัสประจำตัวนี้มีบัญชีแล้ว");
      return;
    }

    const passwordRecord = await createPasswordRecord(password);
    users.push({ studentId, fullName, role, ...passwordRecord });
    localStorage.setItem(USERS_KEY, JSON.stringify(users));

    registerForm.reset();
    document.getElementById("loginId").value = studentId;
    showLogin();
    showMessage("สมัครสมาชิกสำเร็จ กรุณาเข้าสู่ระบบ", true);
  } catch (error) {
    showMessage(error.message || "บันทึกข้อมูลไม่สำเร็จ");
  }
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(loginForm);
  const studentId = String(formData.get("studentId")).trim();
  const password = String(formData.get("password"));

  try {
    const account = getUsers().find((user) => user.studentId === studentId);
    if (!account || !(await verifyPassword(password, account))) {
      showMessage("รหัสประจำตัวหรือรหัสผ่านไม่ถูกต้อง");
      return;
    }

    localStorage.setItem(SESSION_KEY, JSON.stringify({ studentId }));
    loginForm.reset();
    renderDashboard(account);
  } catch (error) {
    showMessage(error.message || "เข้าสู่ระบบไม่สำเร็จ");
  }
});

document.getElementById("logoutButton").addEventListener("click", () => {
  localStorage.removeItem(SESSION_KEY);
  dashboard.classList.add("hidden");
  authSection.classList.remove("hidden");
  showLogin();
});

try {
  const session = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  if (session?.studentId) {
    const account = getUsers().find((user) => user.studentId === session.studentId);
    if (account) {
      renderDashboard(account);
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  }
} catch (error) {
  showMessage(error.message || "กู้คืนสถานะการเข้าสู่ระบบไม่สำเร็จ");
}

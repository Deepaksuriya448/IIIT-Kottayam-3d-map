// 1. Grab elements from index.html
const loginModal = document.getElementById("loginModal");
const navLoginBtn = document.getElementById("navLoginBtn");
const heroLoginBtn = document.getElementById("heroLoginBtn");
const closeModalBtn = document.getElementById("closeModalBtn");
const loginForm = document.getElementById("loginForm");

// 2. Open modal when either Login button is clicked
[navLoginBtn, heroLoginBtn].forEach((btn) => {
  if (btn) {
    btn.addEventListener("click", () => {
      loginModal.classList.remove("hidden");
    });
  }
});

// 3. Close modal on '×' click or outside click
closeModalBtn.addEventListener("click", () => {
  loginModal.classList.add("hidden");
});

window.addEventListener("click", (e) => {
  if (e.target === loginModal) {
    loginModal.classList.add("hidden");
  }
});

// 4. Handle Login form submission and open the 3D map
loginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const rollNo = document.getElementById("rollNo").value.trim();
  if (!rollNo) return;

  // Save user ID in browser storage so map.html can read it
  localStorage.setItem("campusUser", rollNo);

  // Redirect to your existing 3D map page
  window.location.href = "map.html";
});
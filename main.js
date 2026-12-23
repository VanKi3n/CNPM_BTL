const FALLBACK_DB = {
  movies: [
    { id: 1, name: "Đại Chiến Ngân Hà", genre: "Viễn tưởng", duration: 142, age: "T13", rating: 8.8, price: 85000, emoji: "🚀", poster: "https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=700&q=85" },
    { id: 2, name: "Kẻ Trộm Mặt Trăng", genre: "Hoạt hình", duration: 105, age: "P", rating: 8.4, price: 75000, emoji: "🌙", poster: "https://images.unsplash.com/photo-1535016120720-40c646be5580?auto=format&fit=crop&w=700&q=85" }
  ],
  showtimes: ["09:00", "11:30", "14:00", "17:30", "20:00"],
  paymentMethods: ["Thanh toán tại quầy", "Chuyển khoản (mô phỏng)"]
};

let movies = [];
let currentMovie = null;
let selectedSeats = [];
let authMode = "login";
let currentUser = JSON.parse(localStorage.getItem("cinemax_currentUser") || "null");

const $ = (id) => document.getElementById(id);
const getUsers = () => JSON.parse(localStorage.getItem("cinemax_users") || "[]");
const getBookings = () => JSON.parse(localStorage.getItem("cinemax_bookings") || "[]");
const money = (n) => Number(n).toLocaleString("vi-VN") + "đ";

function saveBookings(data) {
  localStorage.setItem("cinemax_bookings", JSON.stringify(data));
}

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2800);
}

function scrollToSection(id) {
  $(id)?.scrollIntoView({ behavior: "smooth" });
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

async function loadDB() {
  try {
    const res = await fetch("json.db", { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json();
  } catch {
    return FALLBACK_DB;
  }
}

function initShowtimes(times = [], payments = []) {
  const timeSelect = $("time");
  timeSelect.innerHTML = times.map((t) => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join("");

  const paymentSelect = $("payment");
  paymentSelect.innerHTML = payments.map((p) => `<option value="${escapeHTML(p)}">${escapeHTML(p)}</option>`).join("");
}

function initDates() {
  const select = $("date");
  select.innerHTML = "";
  const today = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const value = [d.getDate(), d.getMonth() + 1, d.getFullYear()]
      .map((n, index) => (index < 2 ? String(n).padStart(2, "0") : n))
      .join("/");
    const option = document.createElement("option");
    option.value = value;
    option.textContent = i === 0 ? "Hôm nay · " + value : i === 1 ? "Ngày mai · " + value : value;
    select.appendChild(option);
  }
}

function renderMovies() {
  const keyword = $("searchMovie").value.trim().toLowerCase();
  const genre = $("genreFilter").value;
  const sort = $("sortMovie").value;

  let data = movies.filter((m) =>
    m.name.toLowerCase().includes(keyword) &&
    (genre === "all" || m.genre === genre)
  );

  if (sort === "low") data = [...data].sort((a, b) => a.price - b.price);
  if (sort === "high") data = [...data].sort((a, b) => b.price - a.price);

  $("movieList").innerHTML = data.length
    ? data.map((m) => `
      <article class="movie-card">
        <div class="poster">
          <img src="${escapeHTML(m.poster)}" alt="${escapeHTML(m.name)}" data-fallback="true">
          <div class="poster-fallback" style="display:none">${escapeHTML(m.emoji || "🎬")}</div>
          <span class="rating">★ ${escapeHTML(m.rating)}</span>
        </div>
        <div class="movie-info">
          <h3>${escapeHTML(m.name)}</h3>
          <div class="movie-meta">${escapeHTML(m.genre)} · ${escapeHTML(m.duration)} phút · ${escapeHTML(m.age)}</div>
          <div class="movie-bottom">
            <div class="price">${money(m.price)}<small>Giá vé từ</small></div>
            <button class="btn btn-gold" data-movie-id="${m.id}">Đặt vé</button>
          </div>
        </div>
      </article>
    `).join("")
    : `<div class="empty">Không tìm thấy phim phù hợp. Hãy thử từ khóa khác.</div>`;

  $("movieList").querySelectorAll("img[data-fallback]").forEach((img) => {
    img.addEventListener("error", () => {
      img.style.display = "none";
      if (img.nextElementSibling) img.nextElementSibling.style.display = "grid";
    });
  });
}

function chooseMovie(id) {
  currentMovie = movies.find((m) => m.id === id) || null;
  if (!currentMovie) return;
  selectedSeats = [];
  $("selectedMovie").textContent = currentMovie.name;
  $("selectedGenre").textContent = currentMovie.genre + " · " + currentMovie.duration + " phút";
  $("summaryPoster").innerHTML = `<img src="${escapeHTML(currentMovie.poster)}" alt="">`;
  renderSeats();
  updateSummary();
  scrollToSection("booking");
  toast("Đã chọn phim " + currentMovie.name);
}

function seatName(number) {
  return String.fromCharCode(65 + Math.floor((number - 1) / 8)) + ((number - 1) % 8 + 1);
}

function isBooked(seat) {
  if (!currentMovie) return false;
  return getBookings().some((b) =>
    b.status === "Đã đặt" &&
    b.movieId === currentMovie.id &&
    b.date === $("date").value &&
    b.time === $("time").value &&
    b.seats.includes(seat)
  );
}

function renderSeats() {
  const list = $("seatList");
  list.innerHTML = "";
  for (let i = 1; i <= 48; i++) {
    const name = seatName(i);
    const occupied = isBooked(name);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seat";
    btn.textContent = name;
    if (occupied) {
      btn.classList.add("occupied");
      btn.disabled = true;
      btn.title = "Ghế đã được đặt";
    } else if (selectedSeats.includes(name)) {
      btn.classList.add("selected");
      btn.title = "Bỏ chọn ghế";
    } else {
      btn.title = "Chọn ghế";
    }
    if (!occupied) {
      btn.addEventListener("click", () => {
        selectedSeats = selectedSeats.includes(name)
          ? selectedSeats.filter((s) => s !== name)
          : [...selectedSeats, name];
        renderSeats();
        updateSummary();
      });
    }
    list.appendChild(btn);
  }
}

function updateSummary() {
  $("selectedDate").textContent = $("date").value || "--";
  $("selectedTime").textContent = $("time").value || "--";
  $("selectedSeats").textContent = selectedSeats.length ? selectedSeats.join(", ") : "Chưa chọn";
  $("quantity").textContent = selectedSeats.length + " vé";
  $("total").textContent = money(currentMovie ? currentMovie.price * selectedSeats.length : 0);
}

function openAuth(mode = "login") {
  authMode = mode;
  $("authModal").classList.add("show");
  $("authTitle").textContent = mode === "login" ? "Chào mừng trở lại" : "Tạo tài khoản CineMax";
  $("nameGroup").style.display = mode === "register" ? "block" : "none";
  $("authSubmit").textContent = mode === "login" ? "Đăng nhập" : "Tạo tài khoản";
  $("authSwitchText").innerHTML = mode === "login"
    ? 'Chưa có tài khoản? <a href="#" data-switch-auth="register">Đăng ký ngay</a>'
    : 'Đã có tài khoản? <a href="#" data-switch-auth="login">Đăng nhập</a>';
}

function submitAuth() {
  const name = $("authName").value.trim();
  const email = $("authEmail").value.trim().toLowerCase();
  const password = $("authPassword").value;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    toast("Vui lòng nhập email hợp lệ.");
    return;
  }
  if (password.length < 6) {
    toast("Mật khẩu cần ít nhất 6 ký tự.");
    return;
  }

  const users = getUsers();
  if (authMode === "register") {
    if (name.length < 2) {
      toast("Vui lòng nhập họ tên.");
      return;
    }
    if (users.some((u) => u.email === email)) {
      toast("Email đã được đăng ký.");
      return;
    }
    users.push({ name, email, password });
    localStorage.setItem("cinemax_users", JSON.stringify(users));
    $("authName").value = "";
    $("authEmail").value = "";
    $("authPassword").value = "";
    toast("Đăng ký thành công. Hãy đăng nhập.");
    openAuth("login");
    return;
  }

  const user = users.find((u) => u.email === email && u.password === password);
  if (!user) {
    toast("Email hoặc mật khẩu chưa chính xác.");
    return;
  }
  currentUser = { name: user.name, email: user.email };
  localStorage.setItem("cinemax_currentUser", JSON.stringify(currentUser));
  closeModal("authModal");
  updateUserArea();
  renderHistory();
  toast("Xin chào " + user.name + "!");
}

function logout() {
  currentUser = null;
  localStorage.removeItem("cinemax_currentUser");
  updateUserArea();
  renderHistory();
  toast("Bạn đã đăng xuất.");
}

function updateUserArea() {
  if (currentUser) {
    $("userArea").innerHTML = `
      <span class="user-chip">Xin chào, ${escapeHTML(currentUser.name)}</span>
      <button class="btn btn-outline" id="logoutBtn">Đăng xuất</button>
    `;
    $("logoutBtn").addEventListener("click", logout);
  } else {
    $("userArea").innerHTML = `<button class="btn btn-gold" id="openLoginBtn">Đăng nhập</button>`;
    $("openLoginBtn").addEventListener("click", () => openAuth("login"));
  }
}

function openBookingForm() {
  if (!currentUser) {
    toast("Vui lòng đăng nhập trước khi đặt vé.");
    openAuth("login");
    return;
  }
  if (!currentMovie) {
    toast("Bạn cần chọn phim trước.");
    scrollToSection("movies");
    return;
  }
  if (!selectedSeats.length) {
    toast("Vui lòng chọn ít nhất một ghế.");
    return;
  }
  $("bookingUser").textContent = "Khách hàng: " + currentUser.name + " · " + currentUser.email;
  $("bookingModal").classList.add("show");
}

function confirmBooking() {
  const phone = $("customerPhone").value.trim();
  if (!/^\d{10}$/.test(phone)) {
    toast("Số điện thoại cần gồm đúng 10 chữ số.");
    return;
  }
  if (selectedSeats.some(isBooked)) {
    toast("Có ghế vừa được đặt. Vui lòng chọn lại.");
    selectedSeats = [];
    renderSeats();
    updateSummary();
    return;
  }

  const booking = {
    code: "CM" + Date.now(),
    email: currentUser.email,
    customer: currentUser.name,
    phone,
    movieId: currentMovie.id,
    movie: currentMovie.name,
    date: $("date").value,
    time: $("time").value,
    seats: [...selectedSeats],
    total: currentMovie.price * selectedSeats.length,
    payment: $("payment").value,
    status: "Đã đặt",
    createdAt: new Date().toLocaleString("vi-VN")
  };

  const bookings = getBookings();
  bookings.push(booking);
  saveBookings(bookings);
  closeModal("bookingModal");
  $("customerPhone").value = "";
  selectedSeats = [];
  renderSeats();
  updateSummary();
  renderHistory();
  toast("Đặt vé thành công! Mã vé: " + booking.code);
  scrollToSection("history");
}

function renderHistory() {
  const list = $("historyList");
  if (!currentUser) {
    list.innerHTML = `<div class="account-note">Đăng nhập để xem và quản lý vé đã đặt. <button class="btn btn-gold" style="margin-left:8px" id="historyLoginBtn">Đăng nhập</button></div>`;
    $("historyLoginBtn")?.addEventListener("click", () => openAuth("login"));
    return;
  }

  const bookings = getBookings()
    .filter((b) => b.email === currentUser.email)
    .sort((a, b) => b.code.localeCompare(a.code));

  if (!bookings.length) {
    list.innerHTML = `<div class="empty">Bạn chưa có vé nào. Hãy chọn một bộ phim để bắt đầu trải nghiệm.</div>`;
    return;
  }

  list.innerHTML = bookings.map((b) => `
    <article class="ticket">
      <div class="ticket-top">
        <div><div class="ticket-code">${escapeHTML(b.code)}</div><h3>${escapeHTML(b.movie)}</h3></div>
        <span class="ticket-status ${b.status === "Đã hủy" ? "cancelled" : ""}">${escapeHTML(b.status)}</span>
      </div>
      <div class="ticket-details">
        <div><div class="detail-label">Ngày chiếu</div><div class="detail-value">${escapeHTML(b.date)}</div></div>
        <div><div class="detail-label">Suất chiếu</div><div class="detail-value">${escapeHTML(b.time)}</div></div>
        <div><div class="detail-label">Ghế ngồi</div><div class="detail-value">${escapeHTML(b.seats.join(", "))}</div></div>
        <div><div class="detail-label">Thanh toán</div><div class="detail-value">${escapeHTML(b.payment)}</div></div>
      </div>
      <div class="ticket-foot">
        <div><div class="detail-label">Tổng thanh toán</div><div class="ticket-price">${money(b.total)}</div></div>
        ${b.status === "Đã đặt"
          ? `<button class="btn btn-danger" data-cancel-code="${escapeHTML(b.code)}">Hủy vé</button>`
          : `<span class="small">Vé đã hủy</span>`}
      </div>
      <div class="modal-note">Đặt lúc: ${escapeHTML(b.createdAt || "")}</div>
    </article>
  `).join("");
}

function cancelBooking(code) {
  if (!currentUser) return;
  const bookings = getBookings();
  const booking = bookings.find((b) => b.code === code && b.email === currentUser.email);
  if (!booking || booking.status !== "Đã đặt") {
    toast("Không thể hủy vé này.");
    return;
  }
  if (!confirm("Bạn có chắc chắn muốn hủy vé " + code + "?")) return;
  booking.status = "Đã hủy";
  booking.cancelledAt = new Date().toLocaleString("vi-VN");
  saveBookings(bookings);
  renderHistory();
  renderSeats();
  updateSummary();
  toast("Đã hủy vé. Ghế được mở lại trong bản demo.");
}

function closeModal(id) {
  $(id)?.classList.remove("show");
}

function bindEvents() {
  document.querySelectorAll("[data-scroll]").forEach((btn) => {
    btn.addEventListener("click", () => scrollToSection(btn.dataset.scroll));
  });

  $("searchMovie").addEventListener("input", renderMovies);
  $("genreFilter").addEventListener("change", renderMovies);
  $("sortMovie").addEventListener("change", renderMovies);

  $("movieList").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-movie-id]");
    if (btn) chooseMovie(Number(btn.dataset.movieId));
  });

  $("date").addEventListener("change", () => {
    selectedSeats = [];
    renderSeats();
    updateSummary();
  });

  $("time").addEventListener("change", () => {
    selectedSeats = [];
    renderSeats();
    updateSummary();
  });

  $("openBookingBtn").addEventListener("click", openBookingForm);
  $("confirmBookingBtn").addEventListener("click", confirmBooking);
  $("refreshHistoryBtn").addEventListener("click", renderHistory);
  $("navHistory").addEventListener("click", renderHistory);

  $("historyList").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cancel-code]");
    if (btn) cancelBooking(btn.dataset.cancelCode);
  });

  $("authSubmit").addEventListener("click", submitAuth);
  $("authSwitchText").addEventListener("click", (e) => {
    const link = e.target.closest("[data-switch-auth]");
    if (!link) return;
    e.preventDefault();
    openAuth(link.dataset.switchAuth);
  });

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });

  document.querySelectorAll(".modal").forEach((modal) => {
    modal.addEventListener("click", (event) => {
      if (event.target === modal) modal.classList.remove("show");
    });
  });
}

async function init() {
  bindEvents();
  initDates();
  const db = await loadDB();
  movies = Array.isArray(db.movies) ? db.movies : FALLBACK_DB.movies;
  initShowtimes(db.showtimes, db.paymentMethods);
  renderMovies();
  renderSeats();
  updateSummary();
  updateUserArea();
  renderHistory();
}

init();
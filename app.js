import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

// ==========================================
// REPLACE WITH ELTRIVOX FIREBASE CONFIG
// ==========================================
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// Global State
let allCategories = [];
let allProducts = [];
let allOrders = [];
let activeCategory = "ALL";
let cart = JSON.parse(localStorage.getItem("eltrivox_cart") || "[]");

const isAdminPage = Boolean(document.getElementById("adminDashboard"));

// ==========================================
// INITIALIZATION
// ==========================================
document.addEventListener("DOMContentLoaded", async () => {
  const yearEl = document.getElementById("yearSpan");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  if (isAdminPage) {
    initAdminAuth();
  } else {
    renderCart();
    await loadStorefrontData();
  }
});

// ==========================================
// STOREFRONT LOGIC (index.html)
// ==========================================
async function loadStorefrontData() {
  try {
    const catSnap = await getDocs(query(collection(db, "categories"), orderBy("name")));
    allCategories = catSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderCategoryTabs();

    const prodSnap = await getDocs(query(collection(db, "products"), orderBy("createdAt", "desc")));
    allProducts = prodSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    filterProducts();
  } catch (err) {
    console.error("Storefront load error:", err);
    const grid = document.getElementById("productGrid");
    if (grid) {
      grid.innerHTML = `<div class="loading-state">Connect Firebase config in <code>app.js</code> to load live products.</div>`;
    }
  }
}

function renderCategoryTabs() {
  const container = document.getElementById("categoryTabs");
  if (!container) return;

  const buttons = [
    `<button class="pill ${activeCategory === "ALL" ? "active" : ""}" onclick="selectCategory('ALL', this)">All Pieces</button>`
  ];

  allCategories.forEach((cat) => {
    const isActive = activeCategory === cat.name ? "active" : "";
    buttons.push(
      `<button class="pill ${isActive}" onclick="selectCategory('${escapeHtml(cat.name)}', this)">${escapeHtml(cat.name)}</button>`
    );
  });

  container.innerHTML = buttons.join("");
}

window.selectCategory = function (catName, btnEl) {
  activeCategory = catName;
  document.querySelectorAll(".category-pills .pill").forEach((b) => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");
  filterProducts();
};

window.filterProducts = function () {
  const grid = document.getElementById("productGrid");
  if (!grid) return;

  const searchTerm = (document.getElementById("searchInput")?.value || "").toLowerCase().trim();

  const filtered = allProducts.filter((p) => {
    const matchesCat = activeCategory === "ALL" || p.category === activeCategory;
    const matchesSearch =
      !searchTerm ||
      p.title.toLowerCase().includes(searchTerm) ||
      (p.category && p.category.toLowerCase().includes(searchTerm));
    return matchesCat && matchesSearch;
  });

  if (!filtered.length) {
    grid.innerHTML = `<div class="loading-state">No products found in this selection.</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((p) => {
      const variants = Array.isArray(p.variants) && p.variants.length ? p.variants : [];
      const variantHtml = variants.length
        ? `<select id="var-${p.id}" class="variant-select">
            ${variants.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("")}
           </select>`
        : "";

      const oldPriceHtml =
        p.comparePrice && Number(p.comparePrice) > Number(p.price)
          ? `<span class="price-old">৳${Number(p.comparePrice).toLocaleString()}</span>`
          : "";

      const outOfStock = Number(p.stock) <= 0;

      return `
        <article class="product-card">
          <div class="product-img-wrap" onclick="openProductModal('${p.id}')">
            <span class="cat-tag">${escapeHtml(p.category || "General")}</span>
            <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" />
          </div>
          <div class="product-info">
            <h3 class="product-title" onclick="openProductModal('${p.id}')">${escapeHtml(p.title)}</h3>
            <div class="product-price-row">
              <span class="price-now">৳${Number(p.price).toLocaleString()}</span>
              ${oldPriceHtml}
            </div>
            ${variantHtml}
            <div class="card-actions">
              <button class="btn-gold full-width" ${outOfStock ? "disabled" : ""} onclick="addToCart('${p.id}')">
                ${outOfStock ? "Sold Out" : "Add to Bag"}
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
};

window.openProductModal = function (prodId) {
  const p = allProducts.find((item) => item.id === prodId);
  if (!p) return;

  const modal = document.getElementById("productModal");
  const body = document.getElementById("productModalBody");

  body.innerHTML = `
    <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 20px; align-items:start;">
      <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" style="width:100%; aspect-ratio:4/5; object-fit:cover; border:1px solid var(--border-subtle);" />
      <div>
        <p class="eyebrow">${escapeHtml(p.category || "ELTRIVOX")}</p>
        <h2 style="font-family:var(--font-display); font-size:30px; margin-bottom:8px;">${escapeHtml(p.title)}</h2>
        <p class="price-now" style="font-size:20px; margin-bottom:14px;">৳${Number(p.price).toLocaleString()}</p>
        <p class="muted" style="margin-bottom:16px;">${escapeHtml(p.description || "Crafted for elevated everyday wear and utility.")}</p>
        <p style="font-size:12px; color:var(--gold-soft); margin-bottom:18px;">Stock available: ${p.stock ?? 0}</p>
        <button class="btn-gold full-width" onclick="addToCart('${p.id}'); closeProductModal();">Add to Bag</button>
      </div>
    </div>
  `;
  modal.classList.remove("hidden");
};

window.closeProductModal = function () {
  document.getElementById("productModal")?.classList.add("hidden");
};

// ==========================================
// CART & CHECKOUT
// ==========================================
window.toggleCart = function (open) {
  document.getElementById("cartDrawer")?.classList.toggle("open", open);
  document.getElementById("cartOverlay")?.classList.toggle("open", open);
};

window.addToCart = function (prodId) {
  const prod = allProducts.find((p) => p.id === prodId);
  if (!prod) return;

  const varEl = document.getElementById(`var-${prodId}`);
  const selectedVariant = varEl ? varEl.value : (prod.variants?.[0] || "Standard");
  const key = `${prod.id}__${selectedVariant}`;

  const existing = cart.find((item) => item.key === key);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({
      key,
      id: prod.id,
      title: prod.title,
      price: Number(prod.price),
      image: prod.image,
      variant: selectedVariant,
      qty: 1
    });
  }

  saveCart();
  renderCart();
  toggleCart(true);
};

window.changeQty = function (key, delta) {
  const idx = cart.findIndex((c) => c.key === key);
  if (idx === -1) return;
  cart[idx].qty += delta;
  if (cart[idx].qty <= 0) cart.splice(idx, 1);
  saveCart();
  renderCart();
};

function saveCart() {
  localStorage.setItem("eltrivox_cart", JSON.stringify(cart));
}

function renderCart() {
  const countEl = document.getElementById("cartCount");
  const listEl = document.getElementById("cartItems");
  if (!listEl) return;

  const totalQty = cart.reduce((sum, i) => sum + i.qty, 0);
  if (countEl) countEl.textContent = totalQty;

  if (!cart.length) {
    listEl.innerHTML = `<p class="muted" style="padding:18px 0;">Your shopping bag is currently empty.</p>`;
  } else {
    listEl.innerHTML = cart
      .map(
        (item) => `
      <div class="cart-item">
        <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" />
        <div class="cart-item-meta">
          <strong>${escapeHtml(item.title)}</strong>
          <div class="muted">Option: ${escapeHtml(item.variant)} • ৳${item.price.toLocaleString()}</div>
          <div class="qty-controls">
            <button type="button" onclick="changeQty('${item.key}', -1)">-</button>
            <span>${item.qty}</span>
            <button type="button" onclick="changeQty('${item.key}', 1)">+</button>
          </div>
        </div>
      </div>
    `
      )
      .join("");
  }

  updateCartTotals();
}

window.updateCartTotals = function () {
  const subtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const delivery = Number(document.getElementById("deliveryZone")?.value || 70);
  const grand = subtotal + delivery;

  const subEl = document.getElementById("subtotalText");
  const delEl = document.getElementById("deliveryText");
  const grandEl = document.getElementById("grandTotalText");

  if (subEl) subEl.textContent = `৳${subtotal.toLocaleString()}`;
  if (delEl) delEl.textContent = `৳${delivery.toLocaleString()}`;
  if (grandEl) grandEl.textContent = `৳${grand.toLocaleString()}`;
};

window.toggleTrxField = function () {
  const method = document.getElementById("paymentMethod")?.value;
  const box = document.getElementById("mfsInfoBox");
  if (!box) return;
  box.classList.toggle("hidden", method === "Cash on Delivery");
};

window.placeOrder = async function (e) {
  e.preventDefault();
  if (!cart.length) {
    alert("Your bag is empty.");
    return;
  }

  const btn = document.getElementById("placeOrderBtn");
  btn.disabled = true;
  btn.textContent = "Placing Order...";

  const subtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const deliveryCharge = Number(document.getElementById("deliveryZone").value);
  const paymentMethod = document.getElementById("paymentMethod").value;
  const trxId = document.getElementById("trxId").value.trim();

  if (paymentMethod !== "Cash on Delivery" && !trxId) {
    alert(`Please enter your ${paymentMethod} Transaction ID.`);
    btn.disabled = false;
    btn.textContent = "Confirm Order";
    return;
  }

  const orderCode = "ELX-" + Math.floor(10000 + Math.random() * 90000);

  const orderData = {
    orderCode,
    customerName: document.getElementById("custName").value.trim(),
    customerPhone: document.getElementById("custPhone").value.trim(),
    address: document.getElementById("custAddress").value.trim(),
    deliveryZone: deliveryCharge === 70 ? "Inside Dhaka" : "Outside Dhaka",
    deliveryCharge,
    paymentMethod,
    trxId: trxId || "N/A",
    items: cart,
    subtotal,
    totalAmount: subtotal + deliveryCharge,
    status: "Pending",
    createdAt: serverTimestamp()
  };

  try {
    await addDoc(collection(db, "orders"), orderData);
    cart = [];
    saveCart();
    renderCart();
    e.target.reset();
    toggleTrxField();
    toggleCart(false);
    alert(`Order Confirmed!\nYour Order ID: ${orderCode}\nSave this ID to track your delivery.`);
  } catch (err) {
    console.error("Order failed:", err);
    alert("Could not place order. Check Firebase Firestore rules/config.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Confirm Order";
  }
};

// ==========================================
// ORDER TRACKING
// ==========================================
window.openTrackModal = function () {
  document.getElementById("trackModal")?.classList.remove("hidden");
};

window.closeTrackModal = function () {
  document.getElementById("trackModal")?.classList.add("hidden");
};

window.trackOrder = async function () {
  const qVal = document.getElementById("trackQuery").value.trim().toLowerCase();
  const resultEl = document.getElementById("trackResult");
  if (!qVal) return;

  resultEl.innerHTML = `<p class="muted">Searching orders...</p>`;

  try {
    const snap = await getDocs(query(collection(db, "orders"), orderBy("createdAt", "desc")));
    const matches = snap.docs
      .map((d) => d.data())
      .filter(
        (o) =>
          (o.orderCode && o.orderCode.toLowerCase() === qVal) ||
          (o.customerPhone && o.customerPhone.includes(qVal))
      );

    if (!matches.length) {
      resultEl.innerHTML = `<p class="error-text">No order found matching "${escapeHtml(qVal)}".</p>`;
      return;
    }

    resultEl.innerHTML = matches
      .map(
        (o) => `
      <div class="track-order-card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <strong>${escapeHtml(o.orderCode)}</strong>
          <span class="status-pill">${escapeHtml(o.status)}</span>
        </div>
        <div>Customer: ${escapeHtml(o.customerName)} (${escapeHtml(o.deliveryZone)})</div>
        <div>Total: ৳${Number(o.totalAmount).toLocaleString()} • ${escapeHtml(o.paymentMethod)}</div>
      </div>
    `
      )
      .join("");
  } catch (err) {
    resultEl.innerHTML = `<p class="error-text">Unable to fetch orders right now.</p>`;
  }
};

// ==========================================
// ADMIN STUDIO LOGIC (admin.html)
// ==========================================
function initAdminAuth() {
  onAuthStateChanged(auth, async (user) => {
    const loginSec = document.getElementById("adminLoginSection");
    const dashSec = document.getElementById("adminDashboard");

    if (user) {
      loginSec.classList.add("hidden");
      dashSec.classList.remove("hidden");
      await loadAdminData();
    } else {
      loginSec.classList.remove("hidden");
      dashSec.classList.add("hidden");
    }
  });
}

window.adminLogin = async function (e) {
  e.preventDefault();
  const email = document.getElementById("adminEmail").value.trim();
  const password = document.getElementById("adminPassword").value;
  const errEl = document.getElementById("loginError");
  errEl.textContent = "";

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    errEl.textContent = "Invalid credentials or Firebase Auth not enabled yet.";
  }
};

window.adminLogout = async function () {
  await signOut(auth);
};

async function loadAdminData() {
  const [catSnap, prodSnap, orderSnap] = await Promise.all([
    getDocs(query(collection(db, "categories"), orderBy("name"))),
    getDocs(query(collection(db, "products"), orderBy("createdAt", "desc"))),
    getDocs(query(collection(db, "orders"), orderBy("createdAt", "desc")))
  ]);

  allCategories = catSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  allProducts = prodSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  allOrders = orderSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  renderAdminCategories();
  renderAdminProducts();
  renderAdminOrders();
  updateAdminStats();
}

function updateAdminStats() {
  document.getElementById("statCats").textContent = allCategories.length;
  document.getElementById("statProds").textContent = allProducts.length;
  document.getElementById("statOrders").textContent = allOrders.length;

  const rev = allOrders
    .filter((o) => o.status === "Confirmed" || o.status === "Delivered")
    .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

  document.getElementById("statRev").textContent = `৳${rev.toLocaleString()}`;
}

function renderAdminCategories() {
  const chipList = document.getElementById("adminCategoryList");
  const selectEl = document.getElementById("prodCategory");

  chipList.innerHTML = allCategories
    .map(
      (c) => `
      <span class="cat-chip">
        ${escapeHtml(c.name)}
        <button type="button" title="Delete Category" onclick="deleteCategory('${c.id}')">✕</button>
      </span>
    `
    )
    .join("");

  selectEl.innerHTML =
    `<option value="">Select Category *</option>` +
    allCategories.map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join("");
}

window.addCategory = async function (e) {
  e.preventDefault();
  const input = document.getElementById("newCategoryName");
  const name = input.value.trim();
  if (!name) return;

  const exists = allCategories.some((c) => c.name.toLowerCase() === name.toLowerCase());
  if (exists) {
    alert("Category already exists.");
    return;
  }

  await addDoc(collection(db, "categories"), { name, createdAt: serverTimestamp() });
  input.value = "";
  await loadAdminData();
};

window.deleteCategory = async function (catId) {
  if (!confirm("Delete this category?")) return;
  await deleteDoc(doc(db, "categories", catId));
  await loadAdminData();
};

window.saveProduct = async function (e) {
  e.preventDefault();
  const editId = document.getElementById("editProductId").value;

  const rawVariants = document.getElementById("prodVariants").value;
  const variants = rawVariants
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

  const payload = {
    title: document.getElementById("prodTitle").value.trim(),
    category: document.getElementById("prodCategory").value,
    price: Number(document.getElementById("prodPrice").value),
    comparePrice: Number(document.getElementById("prodComparePrice").value || 0),
    stock: Number(document.getElementById("prodStock").value || 0),
    variants,
    image: document.getElementById("prodImage").value.trim(),
    description: document.getElementById("prodDesc").value.trim()
  };

  if (editId) {
    await updateDoc(doc(db, "products", editId), payload);
  } else {
    payload.createdAt = serverTimestamp();
    await addDoc(collection(db, "products"), payload);
  }

  resetProductForm();
  await loadAdminData();
};

window.editProduct = function (prodId) {
  const p = allProducts.find((item) => item.id === prodId);
  if (!p) return;

  document.getElementById("productFormTitle").textContent = "Edit Product";
  document.getElementById("editProductId").value = p.id;
  document.getElementById("prodTitle").value = p.title;
  document.getElementById("prodCategory").value = p.category;
  document.getElementById("prodPrice").value = p.price;
  document.getElementById("prodComparePrice").value = p.comparePrice || "";
  document.getElementById("prodStock").value = p.stock ?? 0;
  document.getElementById("prodVariants").value = (p.variants || []).join(", ");
  document.getElementById("prodImage").value = p.image;
  document.getElementById("prodDesc").value = p.description || "";
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.resetProductForm = function () {
  document.getElementById("productFormTitle").textContent = "2. Add New Product";
  document.getElementById("editProductId").value = "";
  document.getElementById("productForm").reset();
};

window.deleteProduct = async function (prodId) {
  if (!confirm("Remove this product from ELTRIVOX?")) return;
  await deleteDoc(doc(db, "products", prodId));
  await loadAdminData();
};

function renderAdminProducts() {
  document.getElementById("prodListCount").textContent = allProducts.length;
  const tbody = document.getElementById("adminProductTable");

  tbody.innerHTML = allProducts
    .map(
      (p) => `
      <tr>
        <td><img src="${escapeHtml(p.image)}" class="thumb-img" alt="" /></td>
        <td><strong>${escapeHtml(p.title)}</strong></td>
        <td>${escapeHtml(p.category)}</td>
        <td>৳${Number(p.price).toLocaleString()}</td>
        <td>${p.stock ?? 0}</td>
        <td>
          <button class="btn-outline" style="padding:5px 10px;" onclick="editProduct('${p.id}')">Edit</button>
          <button class="btn-outline" style="padding:5px 10px; border-color:var(--danger); color:var(--danger);" onclick="deleteProduct('${p.id}')">Delete</button>
        </td>
      </tr>
    `
    )
    .join("");
}

function renderAdminOrders() {
  document.getElementById("orderListCount").textContent = allOrders.length;
  const tbody = document.getElementById("adminOrderTable");

  tbody.innerHTML = allOrders
    .map((o) => {
      const itemsSummary = (o.items || [])
        .map((i) => `${i.title} (${i.variant}) ×${i.qty}`)
        .join("<br/>");

      const statuses = ["Pending", "Confirmed", "Shipped", "Delivered", "Cancelled"];

      return `
        <tr>
          <td><strong>${escapeHtml(o.orderCode)}</strong></td>
          <td>
            ${escapeHtml(o.customerName)}<br/>
            <span class="muted">${escapeHtml(o.customerPhone)} • ${escapeHtml(o.deliveryZone)}</span><br/>
            <span class="muted">${escapeHtml(o.address)}</span>
          </td>
          <td>${itemsSummary}</td>
          <td>৳${Number(o.totalAmount).toLocaleString()}</td>
          <td>
            ${escapeHtml(o.paymentMethod)}<br/>
            <span class="muted">TrxID: ${escapeHtml(o.trxId || "N/A")}</span>
          </td>
          <td>
            <select onchange="updateOrderStatus('${o.id}', this.value)">
              ${statuses
                .map((st) => `<option value="${st}" ${o.status === st ? "selected" : ""}>${st}</option>`)
                .join("")}
            </select>
          </td>
        </tr>
      `;
    })
    .join("");
}

window.updateOrderStatus = async function (orderId, newStatus) {
  await updateDoc(doc(db, "orders", orderId), { status: newStatus });
  await loadAdminData();
};

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

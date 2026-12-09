/* =========================================================================
   receipts.js
   Loaded as <script type="module">. Stores receipt photos for transactions.

   Why Firestore and not Firebase Storage: Storage on the Spark plan is not
   available, and Supabase needs a second account and a third-party-auth
   setup. A receipt is one small image, so each photo becomes one document
   under users/{uid}/receipts/{transactionId} after being downscaled in the
   browser (max 1000 px, JPEG ~0.72). That keeps the main state document
   small and stays inside the free tier.

   Privacy: the photo lives under the user's own uid path and the Firestore
   rules only let that uid read or write it (see firestore.rules). Nobody
   else can open it, and it is not a public URL.
   ========================================================================= */
const MAX_PX = 1000;
const QUALITY = 0.72;

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error || new Error("read failed"));
    r.readAsDataURL(file);
  });
}

/** Downscale + re-encode to a small JPEG. Falls back to the original data URL if canvas fails. */
async function compressImage(file) {
  const original = await readAsDataURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("decode failed"));
      i.src = original;
    });
    const scale = Math.min(1, MAX_PX / Math.max(img.width || MAX_PX, img.height || MAX_PX));
    const w = Math.max(1, Math.round((img.width || MAX_PX) * scale));
    const h = Math.max(1, Math.round((img.height || MAX_PX) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", QUALITY);
    return { data: dataUrl, w, h, bytes: Math.round((dataUrl.length * 3) / 4) };
  } catch (e) {
    return { data: original, w: 0, h: 0, bytes: Math.round((original.length * 3) / 4), uncompressed: true };
  }
}

window.SB = {
  /**
   * Upload a receipt for a transaction. Returns { path } where path is the
   * transaction id (used as the document id). Throws when offline, so the
   * app's existing IndexedDB queue retries it later.
   */
  async uploadReceipt(uid, transactionId, file) {
    if (!uid || !transactionId || !file) throw new Error("uploadReceipt: missing uid/transactionId/file");
    if (!window.FB || !window.FB.saveReceipt) throw new Error("receipts: Firebase not ready");
    const img = await compressImage(file);
    await window.FB.saveReceipt(uid, transactionId, {
      data: img.data,
      w: img.w, h: img.h, bytes: img.bytes,
      name: String(file.name || "receipt").slice(0, 120),
      createdAt: Date.now(),
    });
    return { path: transactionId };
  },

  /** Returns a displayable URL (data URL) for a stored receipt, or null. */
  async getSignedUrl(path) {
    if (!path || !window.__uid || !window.FB || !window.FB.loadReceipt) return null;
    try {
      const doc = await window.FB.loadReceipt(window.__uid, path);
      return doc && doc.data ? doc.data : null;
    } catch (e) {
      return null; // offline or rules not deployed yet
    }
  },

  /** Delete a stored receipt. */
  async deleteReceipt(path) {
    if (!path || !window.__uid || !window.FB || !window.FB.deleteReceipt) return;
    try { await window.FB.deleteReceipt(window.__uid, path); } catch (e) { /* already gone / offline */ }
  },
};

window.dispatchEvent(new Event("receipts-ready"));

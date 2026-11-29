/* =====================================================================
 * Vue : OTP & messagerie (WhatsApp OpenWA + SMTP)
 * ===================================================================== */
function boolField(id, label, hint) {
  return `<div class="field field-check">
    <label class="check-row" for="${id}">
      <input type="checkbox" id="${id}">
      <span>${esc(label)}</span>
    </label>
    ${hint ? `<p class="field-hint">${esc(hint)}</p>` : ""}
  </div>`;
}

function otpStatusBanner(s) {
  const demo = s.otp_demo_mode === "true" || s.otp_demo_mode === "1" || s.otp_enabled !== "true";
  const wa = s.otp_whatsapp_enabled === "true" && s.otp_whatsapp_base_url?.trim();
  const mail = s.otp_smtp_enabled === "true" && s.otp_smtp_host?.trim();
  const pills = [];
  if (demo) pills.push('<span class="pill orange">Démo</span>');
  else pills.push('<span class="pill green">OTP actif</span>');
  if (wa) pills.push('<span class="pill green">WhatsApp</span>');
  if (mail) pills.push('<span class="pill green">E-mail</span>');
  return `<div class="otp-status${demo ? " demo" : ""}">${pills.join(" ")}</div>`;
}

function collectOtpForm() {
  const boolVal = (id) => {
    const el = $(id);
    return el?.checked ? "true" : "false";
  };
  return {
    otp_enabled: boolVal("#otp_enabled"),
    otp_demo_mode: boolVal("#otp_demo_mode"),
    otp_code_ttl_minutes: $("#otp_code_ttl_minutes")?.value.trim() ?? "",
    otp_default_channel: $("#otp_default_channel")?.value ?? "whatsapp",
    otp_whatsapp_enabled: boolVal("#otp_whatsapp_enabled"),
    otp_whatsapp_base_url: $("#otp_whatsapp_base_url")?.value.trim() ?? "",
    otp_whatsapp_api_key: $("#otp_whatsapp_api_key")?.value ?? "",
    otp_whatsapp_session_id: $("#otp_whatsapp_session_id")?.value.trim() ?? "",
    otp_smtp_enabled: boolVal("#otp_smtp_enabled"),
    otp_smtp_host: $("#otp_smtp_host")?.value.trim() ?? "",
    otp_smtp_port: $("#otp_smtp_port")?.value.trim() ?? "",
    otp_smtp_secure: boolVal("#otp_smtp_secure"),
    otp_smtp_user: $("#otp_smtp_user")?.value.trim() ?? "",
    otp_smtp_pass: $("#otp_smtp_pass")?.value ?? "",
    otp_smtp_from: $("#otp_smtp_from")?.value.trim() ?? "",
  };
}

async function renderOtp(root) {
  const [s, pub] = await Promise.all([
    api("/api/admin/otp-settings"),
    api("/api/settings").catch(() => ({})),
  ]);
  const setCheck = (id, on) => { const el = $(id); if (el) el.checked = on === "true" || on === "1"; };
  root.innerHTML = `
    ${otpStatusBanner(s)}
    <div class="card">
      <h3>Général</h3>
      <div class="form-grid">
        ${boolField("otp_enabled", "OTP réel")}
        ${boolField("otp_demo_mode", "Mode démo")}
        <div class="field">
          <label for="otp_code_ttl_minutes">Validité (min)</label>
          <input id="otp_code_ttl_minutes" type="number" min="1" max="60" value="${esc(s.otp_code_ttl_minutes || "10")}">
        </div>
        <div class="field">
          <label for="otp_default_channel">Canal par défaut</label>
          <select id="otp_default_channel">
            <option value="whatsapp">WhatsApp</option>
            <option value="email">E-mail</option>
          </select>
        </div>
      </div>
    </div>
    <div class="card">
      <h3>WhatsApp</h3>
      <div class="form-grid">
        ${boolField("otp_whatsapp_enabled", "Activer")}
        <div class="field full">
          <label for="otp_whatsapp_base_url">URL</label>
          <input id="otp_whatsapp_base_url" value="${esc(s.otp_whatsapp_base_url || "")}" placeholder="http://openwa:2785">
        </div>
        <div class="field">
          <label for="otp_whatsapp_session_id">Session</label>
          <input id="otp_whatsapp_session_id" value="${esc(s.otp_whatsapp_session_id || "")}" placeholder="monprofperso">
        </div>
        <div class="field full">
          <label for="otp_whatsapp_api_key">Clé API</label>
          <input id="otp_whatsapp_api_key" type="password" value="${esc(s.otp_whatsapp_api_key || "")}" placeholder="Laisser vide pour ne pas changer">
        </div>
      </div>
      <div class="test-row">
        <div class="field">
          <label for="test_whatsapp_phone">Test</label>
          <input id="test_whatsapp_phone" type="tel" placeholder="+2250700000000" value="${esc(pub.contact_phone || "")}">
        </div>
        <button type="button" class="btn btn-ghost" id="testWhatsapp">Tester</button>
      </div>
    </div>
    <div class="card">
      <h3>E-mail</h3>
      <div class="form-grid">
        ${boolField("otp_smtp_enabled", "Activer")}
        <div class="field">
          <label for="otp_smtp_host">Serveur</label>
          <input id="otp_smtp_host" value="${esc(s.otp_smtp_host || "")}" placeholder="smtp.example.com">
        </div>
        <div class="field">
          <label for="otp_smtp_port">Port</label>
          <input id="otp_smtp_port" value="${esc(s.otp_smtp_port || "587")}">
        </div>
        ${boolField("otp_smtp_secure", "TLS (465)")}
        <div class="field">
          <label for="otp_smtp_user">Utilisateur</label>
          <input id="otp_smtp_user" value="${esc(s.otp_smtp_user || "")}">
        </div>
        <div class="field">
          <label for="otp_smtp_pass">Mot de passe</label>
          <input id="otp_smtp_pass" type="password" value="${esc(s.otp_smtp_pass || "")}" placeholder="Laisser vide pour ne pas changer">
        </div>
        <div class="field full">
          <label for="otp_smtp_from">Expéditeur</label>
          <input id="otp_smtp_from" value="${esc(s.otp_smtp_from || "")}" placeholder="noreply@monprofperso.com">
        </div>
      </div>
      <div class="test-row">
        <div class="field">
          <label for="test_smtp_email">Test</label>
          <input id="test_smtp_email" type="email" placeholder="vous@example.com" value="${esc(pub.contact_email || "")}">
        </div>
        <button type="button" class="btn btn-ghost" id="testSmtp">Tester</button>
      </div>
    </div>
    <div class="form-actions">
      <button type="button" class="btn btn-primary" id="saveOtp">Enregistrer</button>
    </div>`;

  setCheck("#otp_enabled", s.otp_enabled);
  setCheck("#otp_demo_mode", s.otp_demo_mode);
  setCheck("#otp_whatsapp_enabled", s.otp_whatsapp_enabled);
  setCheck("#otp_smtp_enabled", s.otp_smtp_enabled);
  setCheck("#otp_smtp_secure", s.otp_smtp_secure);
  $("#otp_default_channel").value = s.otp_default_channel === "email" ? "email" : "whatsapp";

  async function runTest(btn, channel, destinationId, label) {
    const dest = $(destinationId)?.value.trim();
    if (!dest) { toast(`Indiquez ${label} pour le test.`, true); return; }
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Test en cours…";
    try {
      const body = { channel, settings: collectOtpForm() };
      if (channel === "whatsapp") body.phone = normalizePhone(dest);
      else body.email = dest;
      const r = await api("/api/admin/otp-settings/test", { method: "POST", body });
      toast(r.message || "Test réussi");
    } catch (e) {
      toast(e.message || "Échec du test", true);
    } finally {
      btn.disabled = false;
      btn.textContent = prev;
    }
  }

  $("#testWhatsapp").addEventListener("click", () =>
    runTest($("#testWhatsapp"), "whatsapp", "#test_whatsapp_phone", "un numéro"));
  $("#testSmtp").addEventListener("click", () =>
    runTest($("#testSmtp"), "email", "#test_smtp_email", "une adresse e-mail"));

  $("#saveOtp").addEventListener("click", async () => {
    try {
      await api("/api/admin/otp-settings", { method: "PUT", body: collectOtpForm() });
      toast("Configuration OTP enregistrée");
      renderOtp(root);
    } catch (e) { toast(e.message, true); }
  });
}

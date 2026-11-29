"use strict";

const downloadStatus = document.getElementById("download-status");
fetch("/api/downloads/android", { cache: "no-store", signal: AbortSignal.timeout(8000) })
  .then(async (response) => {
    if (!response.ok) throw new Error("Téléchargement indisponible");
    const { apk, playStoreUrl } = await response.json();
    if (playStoreUrl === "https://play.google.com/store/apps/details?id=com.monprofperso.app") {
      const play = document.getElementById("play-link");
      play.href = playStoreUrl;
      play.hidden = false;
    }
    if (apk) {
      document.getElementById("apk-link").hidden = false;
      document.getElementById("apk-details").hidden = false;
      document.getElementById("apk-sha256").textContent = apk.sha256;
      const size = (apk.size / 1024 ** 2).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
      downloadStatus.textContent = `Version ${apk.version} · ${size} Mio`;
    } else {
      downloadStatus.textContent = playStoreUrl ? "Disponible sur Google Play." : "L’application Android sera disponible ici après publication.";
    }
  })
  .catch(() => {
    downloadStatus.textContent = "La disponibilité ne peut pas être vérifiée. Revenez dans un instant.";
  });

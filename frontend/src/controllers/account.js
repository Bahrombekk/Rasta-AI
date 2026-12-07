import { t } from "../i18n.js";

export default function mountPage() {
  const passwordForm = document.getElementById("password-form");
  const accountError = document.getElementById("account-error");
  const passwordButton = passwordForm.querySelector('[type="submit"]');

  rastaSession.then(session => {
    if (!session.enabled) { location.replace("/"); return; }
    if (!session.user) return;
    document.getElementById("account-name").textContent = session.user.username;
    document.getElementById("account-avatar").textContent = session.user.username.slice(0, 2).toUpperCase();
    document.getElementById("account-role").textContent = rastaRole(session.user.role);
    document.getElementById("account-org").textContent = session.user.organization || "";
  });
  passwordForm.onsubmit = async event => {
    event.preventDefault();
    passwordButton.disabled = true;
    accountError.textContent = "";
    try {
      await rastaJson("/api/session/password", "POST", Object.fromEntries(new FormData(passwordForm)));
      location.replace("/login");
    } catch (error) {
      accountError.textContent = error.message;
      passwordButton.disabled = false;
    }
  };
  passwordButton.disabled = false;
  const logout = document.getElementById("account-logout");
  logout.onclick = async () => {
    logout.disabled = true;
    try {
      await rastaJson("/api/session/logout", "POST");
      location.replace("/login");
    } catch (error) {
      logout.disabled = false;
      toast(t("Hisobdan chiqishda xato yuz berdi."));
    }
  };
}

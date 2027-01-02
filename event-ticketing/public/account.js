const lastEmail = localStorage.getItem("ticketingLastEmail");
const loginEmail = document.querySelector("#login-email");
if (lastEmail && loginEmail) loginEmail.value = lastEmail;

async function sendForm(form, url, message, onSuccess) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (data.email) localStorage.setItem("ticketingLastEmail", data.email.trim());
    message.textContent = "Please wait...";
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      const result = await response.json();
      if (!response.ok) {
        message.textContent = result.error || "Something went wrong.";
        return;
      }
      message.textContent = result.message;
      onSuccess(result);
      form.reset();
    } catch {
      message.textContent = "Could not reach the server. Please try again.";
    }
  });
}

sendForm(document.querySelector("#signup-form"), "/users/add-user",
  document.querySelector("#signup-message"), () => {});

sendForm(document.querySelector("#login-form"), "/users/login-user",
  document.querySelector("#login-message"), (result) => {
    sessionStorage.setItem("ticketingToken", result.token);
    sessionStorage.setItem("ticketingUser", JSON.stringify(result.user));
    location.href = "/dashboard.html";
  });

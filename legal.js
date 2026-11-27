let ar = 0; const E = [...document.querySelectorAll("[data-ar]")]; E.forEach(e => e.dataset.en = e.textContent);
        document.getElementById("lg").onclick = () => { ar = !ar; E.forEach(e => e.textContent = ar ? e.dataset.ar : e.dataset.en); document.documentElement.dir = ar ? "rtl" : "ltr"; document.documentElement.lang = ar ? "ar" : "en"; document.getElementById("lg").textContent = ar ? "English" : "العربية" };
        if ((navigator.language || "").startsWith("ar")) document.getElementById("lg").click();

(() => {
    const themeToggle = document.getElementById("theme-toggle");
    const root = document.documentElement;
    const validThemes = ["light", "dark"];

    let savedTheme = null;
    try {
        savedTheme = localStorage.getItem("theme");
    } catch (error) {
        // Storage may be unavailable; fall back to system preference
    }
    const initialTheme = validThemes.includes(savedTheme) ? 
    savedTheme : (window.matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light");
    const setTheme = (theme) => {
        root.dataset.theme = theme;
        themeToggle.textContext = `Switch to ${theme === "dark" ? "light" : "dark"} mode`;
        themeToggle.setAttribute("aria-label", `Switch to ${theme === "dark" ? "light" : "dark"} mode`);
        themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
    };

    setTheme(initialTheme);

    themeToggle.addEventListener("click", () => {
        const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
        setTheme(nextTheme);
        try {
            localStorage.setItem("theme", nextTheme);
        } catch (error) {
            // The selected theme remains active for this page even if it cannot be saved.
        }
    });
})();
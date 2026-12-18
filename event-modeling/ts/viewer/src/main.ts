import { createApp } from "vue"
import App from "./App.vue"
import "./style.css"

// Measure the first layout with the viewer fonts, or the system fallbacks if loading fails.
await Promise.allSettled(Array.from(document.fonts, (face) => face.load()))
createApp(App).mount("#app")

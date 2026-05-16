// If you want to use Phoenix channels, run `mix help phx.gen.channel`
// to get started and then uncomment the line below.
// import "./user_socket.js"

// You can include dependencies in two ways.
//
// The simplest option is to put them in assets/vendor and
// import them using relative paths:
//
//     import "../vendor/some-package.js"
//
// Alternatively, you can `npm install some-package --prefix assets` and import
// them using a path starting with the package name:
//
//     import "some-package"
//
// If you have dependencies that try to import CSS, esbuild will generate a separate `app.css` file.
// To load it, simply add a second `<link>` to your `root.html.heex` file.

// Include phoenix_html to handle method=PUT/DELETE in forms and buttons.
import "phoenix_html"
// Establish Phoenix Socket and LiveView configuration.
import {Socket} from "phoenix"
import {LiveSocket} from "phoenix_live_view"
import {hooks as colocatedHooks} from "phoenix-colocated/attractor_phoenix"
import {PipelineBuilder} from "./pipeline_builder"
import topbar from "../vendor/topbar"

const ThemeController = {
  storageKey: "phx:theme",

  init() {
    if (!document.documentElement.hasAttribute("data-theme")) {
      this.setTheme(this.storedTheme() || "system")
    }

    window.addEventListener("storage", event => {
      if (event.key === this.storageKey) this.setTheme(event.newValue || "system")
    })

    window.addEventListener("phx:set-theme", event => {
      this.setTheme(event.target?.dataset?.phxTheme || "system")
    })
  },

  storedTheme() {
    try {
      return window.localStorage.getItem(this.storageKey)
    } catch (_error) {
      return null
    }
  },

  setTheme(theme) {
    if (theme === "system") {
      this.removeStoredTheme()
      document.documentElement.removeAttribute("data-theme")
    } else {
      this.storeTheme(theme)
      document.documentElement.setAttribute("data-theme", theme)
    }
  },

  storeTheme(theme) {
    try {
      window.localStorage.setItem(this.storageKey, theme)
    } catch (_error) {
      // Theme switching still works for the current page when storage is unavailable.
    }
  },

  removeStoredTheme() {
    try {
      window.localStorage.removeItem(this.storageKey)
    } catch (_error) {
      // Private or embedded browsing contexts can reject localStorage access.
    }
  },
}

ThemeController.init()

const CreateProgressTimer = {
  mounted() {
    this.secondsEl = this.el.querySelector("[data-create-elapsed]")
    this.statusEl = this.el.querySelector("[data-create-status]")
    this.interval = null
    this.startedAt = null

    this.onPageLoadingStart = event => {
      if (!this.isCreateFormEvent(event)) return
      this.startTimer()
    }

    this.onPageLoadingStop = event => {
      if (!this.isCreateFormEvent(event)) return
      this.stopTimer()
    }

    window.addEventListener("phx:page-loading-start", this.onPageLoadingStart)
    window.addEventListener("phx:page-loading-stop", this.onPageLoadingStop)
  },

  destroyed() {
    this.stopTimer()
    window.removeEventListener("phx:page-loading-start", this.onPageLoadingStart)
    window.removeEventListener("phx:page-loading-stop", this.onPageLoadingStop)
  },

  isCreateFormEvent(event) {
    const target = event.detail?.target
    if (!target) return false
    if (target.id === "create-pipeline-form") return true
    return typeof target.closest === "function" && !!target.closest("#create-pipeline-form")
  },

  startTimer() {
    if (this.interval) return
    this.startedAt = Date.now()
    this.updateTimer()
    this.interval = window.setInterval(() => this.updateTimer(), 1000)
    if (this.statusEl) this.statusEl.textContent = "Generating DOT"
  },

  stopTimer() {
    if (this.interval) {
      window.clearInterval(this.interval)
      this.interval = null
    }
    this.startedAt = null
    if (this.secondsEl) this.secondsEl.textContent = "0s"
    if (this.statusEl) this.statusEl.textContent = "Ready"
  },

  updateTimer() {
    if (!this.secondsEl || !this.startedAt) return
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - this.startedAt) / 1000))
    this.secondsEl.textContent = `${elapsedSeconds}s`
  },
}

const OperatorConnection = {
  mounted() {
    this.pushState("live")
  },

  disconnected() {
    this.pushState("reconnecting")
  },

  reconnected() {
    this.pushState("live")
  },

  pushState(state) {
    this.pushEvent("operator_connection_state", {state})
  },
}

const csrfToken = document.querySelector("meta[name='csrf-token']").getAttribute("content")
const liveSocket = new LiveSocket("/live", Socket, {
  longPollFallbackMs: 2500,
  params: {_csrf_token: csrfToken},
  hooks: {...colocatedHooks, PipelineBuilder, CreateProgressTimer, OperatorConnection},
})

// Show progress bar on live navigation and form submits
topbar.config({barColors: {0: "#29d"}, shadowColor: "rgba(0, 0, 0, .3)"})
window.addEventListener("phx:page-loading-start", _info => topbar.show(300))
window.addEventListener("phx:page-loading-stop", _info => topbar.hide())

// connect if there are any LiveViews on the page
liveSocket.connect()

// expose liveSocket on window for web console debug logs and latency simulation:
// >> liveSocket.enableDebug()
// >> liveSocket.enableLatencySim(1000)  // enabled for duration of browser session
// >> liveSocket.disableLatencySim()
window.liveSocket = liveSocket
window.builderCommands = {
  openPalette() {
    window.dispatchEvent(new CustomEvent("builder:command-palette:open"))
  },
  openShortcuts() {
    window.dispatchEvent(new CustomEvent("builder:shortcuts:open"))
  },
}

// The lines below enable quality of life phoenix_live_reload
// development features:
//
//     1. stream server logs to the browser console
//     2. click on elements to jump to their definitions in your code editor
//
if (process.env.NODE_ENV === "development") {
  window.addEventListener("phx:live_reload:attached", ({detail: reloader}) => {
    // Enable server log streaming to client.
    // Disable with reloader.disableServerLogs()
    reloader.enableServerLogs()

    // Open configured PLUG_EDITOR at file:line of the clicked element's HEEx component
    //
    //   * click with "c" key pressed to open at caller location
    //   * click with "d" key pressed to open at function component definition location
    let keyDown
    window.addEventListener("keydown", e => keyDown = e.key)
    window.addEventListener("keyup", _e => keyDown = null)
    window.addEventListener("click", e => {
      if(keyDown === "c"){
        e.preventDefault()
        e.stopImmediatePropagation()
        reloader.openEditorAtCaller(e.target)
      } else if(keyDown === "d"){
        e.preventDefault()
        e.stopImmediatePropagation()
        reloader.openEditorAtDef(e.target)
      }
    }, true)

    window.liveReloader = reloader
  })
}

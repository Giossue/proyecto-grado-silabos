;(function (window) {
  "use strict"
  var plugin = window.Asc.plugin
  var GROUPS = [
    { origin: "formulario:", label: "Respuestas del formulario" },
    { origin: "sistema:", label: "Datos del sistema" },
  ]
  var WIDTH = 320
  var MAX_HEIGHT = 260
  var fields = []
  var typed = ""
  var shown = false
  var inserting = false
  var chosen = 0

  var plain = function (text) {
    return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  }

  var options = function () {
    return Array.prototype.slice.call(document.querySelectorAll(".campo"))
  }

  var choose = function (index) {
    var all = options()
    if (!all.length) return
    chosen = (index + all.length) % all.length
    all.forEach(function (option, place) {
      option.setAttribute("aria-selected", String(place === chosen))
    })
    all[chosen].scrollIntoView({ block: "nearest" })
  }

  var hide = function () {
    if (!shown) return
    shown = false
    plugin.executeMethod("UnShowInputHelper", [plugin.guid])
  }

  var draw = function (found) {
    var list = document.getElementById("lista")
    list.textContent = ""
    GROUPS.forEach(function (group) {
      var own = found.filter(function (field) {
        return field.clave.indexOf(group.origin) === 0
      })
      if (!own.length) return
      var title = document.createElement("div")
      title.className = "origen"
      title.textContent = group.label
      list.appendChild(title)
      own.forEach(function (field) {
        var option = document.createElement("div")
        option.className = "campo"
        option.setAttribute("role", "option")
        option.textContent = field.nombre
        option.dataset.clave = field.clave
        list.appendChild(option)
      })
    })
    choose(0)
  }

  var suggest = function () {
    var open = typed.lastIndexOf("{{")
    if (open < 0) return hide()
    var wanted = plain(typed.slice(open + 2))
    var found = fields.filter(function (field) {
      return plain(field.nombre).indexOf(wanted) >= 0
    })
    if (!found.length) return hide()
    draw(found)
    shown = true
    plugin.executeMethod("ShowInputHelper", [plugin.guid, WIDTH, Math.min(document.getElementById("lista").scrollHeight + 2, MAX_HEIGHT), false])
  }

  var insert = function (field, replaced) {
    inserting = true
    window.Asc.scope.campo = { clave: JSON.stringify({ clave: field.clave }), nombre: field.nombre }
    plugin.executeMethod("InputText", ["", replaced], function () {
      plugin.callCommand(
        function () {
          var control = Api.CreateInlineLvlSdt()
          control.AddText(Asc.scope.campo.nombre)
          control.SetTag(Asc.scope.campo.clave)
          control.SetAlias(Asc.scope.campo.nombre)
          control.SetLock("contentLocked")
          var line = Api.CreateParagraph()
          line.AddInlineLvlSdt(control)
          Api.GetDocument().InsertContent([line], true)
        },
        false,
        true,
        function () {
          inserting = false
          typed = ""
        },
      )
    })
  }

  var accept = function () {
    var option = options()[chosen]
    var field = fields.filter(function (one) {
      return option && one.clave === option.dataset.clave
    })[0]
    var replaced = typed.slice(typed.lastIndexOf("{{"))
    hide()
    typed = ""
    if (field) insert(field, replaced)
  }

  plugin.init = function () {
    window.top.postMessage({ campos: "pide" }, window.location.origin)
  }

  plugin.button = function () {}

  plugin.event_onInputHelperClear = function () {
    typed = ""
    hide()
  }

  plugin.event_onInputHelperInput = function (data) {
    if (inserting) return
    typed = data.add ? typed + data.text : data.text
    suggest()
  }

  plugin.event_onKeyDown = function (data) {
    if (!shown) return
    if (data.keyCode === 27) hide()
    else if (data.keyCode === 13 || data.keyCode === 9) accept()
    else if (data.keyCode === 38) choose(chosen - 1)
    else if (data.keyCode === 40) choose(chosen + 1)
  }

  window.addEventListener("mousedown", function (event) {
    var option = event.target.closest && event.target.closest(".campo")
    if (!option) return
    event.preventDefault()
    choose(options().indexOf(option))
    accept()
  })

  window.addEventListener("message", function (event) {
    if (event.origin !== window.location.origin || event.source !== window.top || !event.data) return
    if (event.data.campos === "lista") fields = event.data.lista
    if (event.data.campos === "guardado") {
      plugin.callCommand(
        function () {
          Api.Save()
        },
        false,
        false,
      )
    }
  })
})(window)

;(function (window) {
  "use strict"
  var plugin = window.Asc.plugin
  var GROUPS = [
    { origin: "formulario:", label: "Respuestas del formulario" },
    { origin: "sistema:", label: "Datos del sistema" },
  ]
  var WIDTH = 320
  var MAX_HEIGHT = 260
  var PADDING = 6
  var SETTLE = 40
  var fields = []
  var typed = ""
  var watching = false
  var dismissed = false
  var shown = false
  var inserting = false
  var pending = 0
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

  var height = function () {
    var last = document.getElementById("lista").lastElementChild
    return Math.min(last.offsetTop + last.offsetHeight + PADDING, MAX_HEIGHT)
  }

  var matching = function (wanted) {
    var words = plain(wanted).split(/\s+/)
    return fields.filter(function (field) {
      var name = plain(field.nombre)
      return words.every(function (word) {
        return name.indexOf(word) >= 0
      })
    })
  }

  var suggest = function (written) {
    var open = written.lastIndexOf("{{")
    watching = open >= 0
    if (!watching) dismissed = false
    typed = watching ? written.slice(open) : ""
    var found = watching && !dismissed ? matching(typed.slice(2)) : []
    if (!found.length) return hide()
    draw(found)
    shown = true
    plugin.executeMethod("ShowInputHelper", [plugin.guid, WIDTH, height(), false])
  }

  var read = function () {
    if (inserting) return
    plugin.executeMethod("GetCurrentSentence", ["beforeCursor"], function (written) {
      if (!inserting) suggest(written || "")
    })
  }

  var readSoon = function () {
    clearTimeout(pending)
    pending = setTimeout(read, SETTLE)
  }

  var send = function (field, replaced, command) {
    inserting = true
    window.Asc.scope.campo = { clave: JSON.stringify({ clave: field.clave }), nombre: field.nombre, texto: field.texto || field.nombre, escrito: replaced, tabla: field.tabla }
    plugin.callCommand(command, false, true, function () {
      inserting = false
      watching = false
    })
  }

  var insert = function (field, replaced) {
    send(field, replaced, function () {
      var field = Asc.scope.campo
      var sheet = Api.GetDocument()
      var run = sheet.GetCurrentRun()
      var text = run ? run.GetText() : ""
      var start = text.lastIndexOf(field.escrito)
      var control = Api.CreateInlineLvlSdt()
      control.AddText(field.texto)
      if (run) control.SetTextPr(run.GetTextPr())
      control.SetTag(field.clave)
      control.SetAlias(field.nombre)
      control.SetLock("contentLocked")
      if (start >= 0 && !/[\t\r\n]/.test(text)) {
        var paragraph = run.GetParentParagraph()
        var place = run.GetPosInParent()
        var rest = run.Copy()
        rest.SetText(text.slice(start + field.escrito.length))
        run.SetText(text.slice(0, start))
        paragraph.AddElement(control, place + 1)
        paragraph.AddElement(rest, place + 2)
        rest.MoveCursorToPos(0)
        return
      }
      sheet.MoveCursorLeft(field.escrito.length, true)
      sheet.GetRangeBySelect().Delete()
      var line = Api.CreateParagraph()
      line.AddInlineLvlSdt(control)
      sheet.InsertContent([line], true)
    })
  }

  var insertTable = function (field, replaced) {
    send(field, replaced, function () {
      var design = Asc.scope.campo.tabla
      var typed = Asc.scope.campo.escrito
      var sheet = Api.GetDocument()
      var run = sheet.GetCurrentRun()
      var look = run ? run.GetTextPr() : null
      var text = run ? run.GetText() : ""
      var start = text.lastIndexOf(typed)
      if (start >= 0) {
        run.SetText(text.slice(0, start) + text.slice(start + typed.length))
        run.MoveCursorToPos(start)
      } else {
        sheet.MoveCursorLeft(typed.length, true)
        sheet.GetRangeBySelect().Delete()
      }
      var width = design.columnas.reduce(function (sum, column) {
        return sum + column
      }, 0)
      var table = Api.CreateTable(design.filas, design.columnas.length)
      table.SetWidth("percent", 100)
      table.SetTableLayout("fixed")
      ;["Top", "Left", "Bottom", "Right", "InsideH", "InsideV"].forEach(function (side) {
        table["SetTableBorder" + side]("single", 4, 0, 0, 0, 0)
      })
      var cells = []
      for (var row = 0; row < design.filas; row++) {
        cells.push(
          design.columnas.map(function (column, place) {
            var cell = table.GetCell(row, place)
            cell.SetWidth("twips", Math.round((column / width) * 9000))
            return cell
          }),
        )
      }
      var write = function (paragraph, piece) {
        if (piece.texto !== undefined) {
          var text = paragraph.AddText(piece.texto)
          if (look) text.SetTextPr(look)
          return
        }
        var control = Api.CreateInlineLvlSdt()
        control.AddText(piece.nombre)
        if (look) control.SetTextPr(look)
        control.SetTag(JSON.stringify({ clave: "formulario:" + piece.clave }))
        control.SetAlias(piece.nombre)
        control.SetLock("contentLocked")
        paragraph.AddInlineLvlSdt(control)
      }
      design.celdas.forEach(function (drawn) {
        var content = cells[drawn.fila][drawn.columna].GetContent()
        drawn.renglones.forEach(function (pieces, index) {
          var paragraph = index === 0 ? content.GetElement(0) : Api.CreateParagraph()
          paragraph.SetSpacingBefore(0)
          paragraph.SetSpacingAfter(0)
          pieces.forEach(function (piece) {
            write(paragraph, piece)
          })
          if (index > 0) content.Push(paragraph)
        })
      })
      design.celdas.slice().reverse().forEach(function (drawn) {
        if (drawn.filas * drawn.columnas === 1) return
        var joined = []
        for (var down = 0; down < drawn.filas; down++) joined = joined.concat(cells[drawn.fila + down].slice(drawn.columna, drawn.columna + drawn.columnas))
        var content = table.MergeCells(joined).GetContent()
        for (var last = content.GetElementsCount() - 1; last >= Math.max(1, drawn.renglones.length); last--) content.RemoveElement(last)
      })
      sheet.InsertContent([table])
    })
  }

  var accept = function () {
    var option = options()[chosen]
    var field = fields.filter(function (one) {
      return option && one.clave === option.dataset.clave
    })[0]
    hide()
    if (field) (field.tabla ? insertTable : insert)(field, typed)
  }

  plugin.init = function () {
    window.top.postMessage({ campos: "pide" }, window.location.origin)
  }

  plugin.button = function () {}

  plugin.event_onInputHelperClear = function () {
    if (watching) readSoon()
  }

  plugin.event_onInputHelperInput = function (data) {
    if (data.text === "{{") dismissed = false
    if (watching || data.text.indexOf("{{") >= 0) readSoon()
  }

  plugin.event_onKeyDown = function (data) {
    if (!shown) return watching && readSoon()
    if (data.keyCode === 27) {
      dismissed = true
      hide()
    } else if (data.keyCode === 13 || data.keyCode === 9) accept()
    else if (data.keyCode === 38) choose(chosen - 1)
    else if (data.keyCode === 40) choose(chosen + 1)
    else readSoon()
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

;(function (window) {
  "use strict"
  var plugin = window.Asc.plugin
  var SYSTEM = "Datos del sistema"
  var ICON_ROOM = "\u00a0\u00a0\u00a0\u00a0"
  var SVG = "http://www.w3.org/2000/svg"
  var FORM_ICON = "M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"
  var SYSTEM_ICON =
    "M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"
  var WIDTH = 320
  var MAX_HEIGHT = 260
  var PADDING = 6
  var SETTLE = 40
  var GLYPHS = { repite: "\u21bb", suma: "\u03a3" }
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

  var groupOf = function (field) {
    return field.seccion || SYSTEM
  }

  var iconOf = function (field) {
    var icon = document.createElementNS(SVG, "svg")
    var path = document.createElementNS(SVG, "path")
    icon.setAttribute("viewBox", "0 0 24 24")
    icon.setAttribute("class", "icono")
    icon.setAttribute("aria-hidden", "true")
    path.setAttribute("d", field.clave.indexOf("sistema:") === 0 ? SYSTEM_ICON : FORM_ICON)
    icon.appendChild(path)
    return icon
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
    var group = null
    found.forEach(function (field) {
      if (groupOf(field) !== group) {
        group = groupOf(field)
        var title = document.createElement("div")
        title.className = "origen"
        title.textContent = group
        list.appendChild(title)
      }
      var option = document.createElement("div")
      option.className = "campo"
      option.setAttribute("role", "option")
      option.appendChild(iconOf(field))
      option.appendChild(document.createTextNode(field.nombre))
      option.dataset.clave = field.clave
      list.appendChild(option)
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
      var name = plain(field.nombre + " " + groupOf(field))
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

  var glyphsOf = function (kinds) {
    var found = {}
    Object.keys(kinds || {}).forEach(function (key) {
      if (GLYPHS[kinds[key]]) found[key] = GLYPHS[kinds[key]] + " "
    })
    return found
  }

  var send = function (field, replaced, command) {
    inserting = true
    window.Asc.scope.campo = { clave: JSON.stringify({ clave: field.clave }), nombre: field.nombre, texto: field.texto || ICON_ROOM + field.nombre, espacio: ICON_ROOM, escrito: replaced, tabla: field.tabla, aviso: field.aviso, leyenda: field.leyenda, cierre: field.cierre, imagen: field.imagen, glifos: glyphsOf(field.tipos) }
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
      var paragraph = run ? run.GetParentParagraph() : null
      if (start >= 0 && !/[\t\r\n]/.test(text) && !paragraph.GetAllDrawingObjects().length) {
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

  var tableCommand = function () {
    var design = Asc.scope.campo.tabla
    var typed = Asc.scope.campo.escrito
    var replacing = Asc.scope.campo.reemplazar
    var sheet = Api.GetDocument()
    var look = null
    var old = null
    if (replacing) {
      var wanted = '{"clave":"' + replacing + '/'
      var found = sheet.GetAllTables().filter(function (candidate) {
        if (candidate.GetTableTitle() === '{"clave":"' + replacing + '"}') return true
        for (var r = 0; r < candidate.GetRowsCount(); r++) {
          var row = candidate.GetRow(r)
          for (var c = 0; c < row.GetCellsCount(); c++) {
            var content = row.GetCell(c).GetContent()
            for (var e = 0; e < content.GetElementsCount(); e++) {
              var part = content.GetElement(e)
              if (!part.GetAllContentControls) continue
              var controls = part.GetAllContentControls()
              for (var k = 0; k < controls.length; k++) if (String(controls[k].GetTag()).indexOf(wanted) === 0) return true
            }
          }
        }
        return false
      })
      old = found[0]
      if (!old) return false
      for (var row0 = 0; row0 < old.GetRowsCount() && !look; row0++) {
        var line0 = old.GetRow(row0)
        for (var col0 = 0; col0 < line0.GetCellsCount() && !look; col0++) {
          var box = line0.GetCell(col0).GetContent()
          for (var part0 = 0; part0 < box.GetElementsCount() && !look; part0++) {
            var para = box.GetElement(part0)
            if (!para.GetAllContentControls) continue
            var inside = para.GetAllContentControls()
            if (inside.length && inside[0].GetElementsCount()) {
              var inner = inside[0].GetElement(0)
              if (inner && inner.GetTextPr) look = inner.GetTextPr()
            }
          }
        }
      }
    } else {
      var run = sheet.GetCurrentRun()
      look = run ? run.GetTextPr() : null
      var text = run ? run.GetText() : ""
      var start = text.lastIndexOf(typed)
      if (start >= 0 && !run.GetParentParagraph().GetAllDrawingObjects().length) {
        run.SetText(text.slice(0, start) + text.slice(start + typed.length))
        run.MoveCursorToPos(start)
      } else {
        sheet.MoveCursorLeft(typed.length, true)
        sheet.GetRangeBySelect().Delete()
      }
    }
    var width = design.columnas.reduce(function (sum, column) {
      return sum + column
    }, 0)
    var table = Api.CreateTable(design.filas, design.columnas.length)
    table.SetTableTitle(Asc.scope.campo.clave)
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
      control.AddText(Asc.scope.campo.espacio + ((Asc.scope.campo.glifos || {})[piece.clave] || "") + piece.nombre)
      if (look) control.SetTextPr(look)
      control.SetTag(JSON.stringify({ clave: "formulario:" + piece.clave }))
      control.SetAlias(piece.nombre)
      control.SetLock("contentLocked")
      paragraph.AddInlineLvlSdt(control)
    }
    var sides = { center: "center", right: "right", justify: "both" }
    design.celdas.forEach(function (drawn) {
      var content = cells[drawn.fila][drawn.columna].GetContent()
      var side = sides[drawn.alineacion]
      drawn.renglones.forEach(function (pieces, index) {
        var paragraph = index === 0 ? content.GetElement(0) : Api.CreateParagraph()
        paragraph.SetSpacingBefore(0)
        paragraph.SetSpacingAfter(0)
        if (side) paragraph.SetJc(side)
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
    if (old) {
      old.ReplaceByElement(table)
      return true
    }
    var noticeLine = function (notice, keep) {
      var line = Api.CreateParagraph()
      line.SetSpacingBefore(0)
      line.SetSpacingAfter(0)
      if (keep) line.SetKeepNext(true)
      var sign = Api.CreateInlineLvlSdt()
      sign.AddText(Asc.scope.campo.espacio + notice.texto)
      sign.SetTag(JSON.stringify({ clave: notice.clave }))
      sign.SetAlias(notice.texto)
      sign.SetLock("contentLocked")
      line.AddInlineLvlSdt(sign)
      return line
    }
    var content = []
    if (Asc.scope.campo.aviso) content.push(noticeLine(Asc.scope.campo.aviso, true))
    if (Asc.scope.campo.leyenda) content.push(noticeLine(Asc.scope.campo.leyenda, true))
    content.push(table)
    if (Asc.scope.campo.cierre) content.push(noticeLine(Asc.scope.campo.cierre, false))
    sheet.InsertContent(content)
  }

  var insertTable = function (field, replaced) {
    send(field, replaced, tableCommand)
  }

  var dataOf = function (address, done) {
    fetch(address)
      .then(function (response) {
        return response.blob()
      })
      .then(function (file) {
        var reader = new FileReader()
        reader.onload = function () {
          done(reader.result)
        }
        reader.readAsDataURL(file)
      })
  }

  var insertImage = function (field, replaced) {
    dataOf(field.imagen.origen, function (origen) {
      var imagen = Object.assign({}, field.imagen, { origen: origen })
      send(Object.assign({}, field, { imagen: imagen }), replaced, function () {
        var EMU_PER_CM = 360000
        var field = Asc.scope.campo
        var sheet = Api.GetDocument()
        var run = sheet.GetCurrentRun()
        var text = run ? run.GetText() : ""
        var paragraph = run ? run.GetParentParagraph() : null
        var image = Api.CreateImage(field.imagen.origen, field.imagen.ancho * EMU_PER_CM, field.imagen.alto * EMU_PER_CM)
        image.SetName(field.nombre)
        image.SetDescription(field.imagen.marca)
        image.SetLockAspect(true)
        if (!paragraph || !paragraph.GetParentTableCell()) {
          image.SetWrappingStyle("inFront")
          image.SetHorAlign("margin", "right")
          image.SetVerPosition("paragraph", 0)
        }
        var start = text.lastIndexOf(field.escrito)
        if (start >= 0 && !/[\t\r\n]/.test(text) && !paragraph.GetAllDrawingObjects().length) {
          var place = run.GetPosInParent()
          var rest = run.Copy()
          var holder = Api.CreateRun()
          rest.SetText(text.slice(start + field.escrito.length))
          run.SetText(text.slice(0, start))
          holder.AddDrawing(image)
          paragraph.AddElement(holder, place + 1)
          paragraph.AddElement(rest, place + 2)
          rest.MoveCursorToPos(0)
          return
        }
        sheet.MoveCursorLeft(field.escrito.length, true)
        sheet.GetRangeBySelect().Delete()
        var line = Api.CreateParagraph()
        line.AddDrawing(image)
        sheet.InsertContent([line], true)
      })
    })
  }

  var talk = function (message) {
    window.top.postMessage(message, window.location.origin)
  }

  var keyOfTag = function (tag) {
    try {
      return String(JSON.parse(tag).clave || "")
    } catch (error) {
      return ""
    }
  }

  var keysOf = function (tags) {
    return tags.map(keyOfTag).filter(Boolean)
  }

  var inventory = function () {
    plugin.callCommand(
      function () {
        var sheet = Api.GetDocument()
        var tagsOf = function (table) {
          var tags = []
          for (var r = 0; r < table.GetRowsCount(); r++) {
            var row = table.GetRow(r)
            for (var c = 0; c < row.GetCellsCount(); c++) {
              var content = row.GetCell(c).GetContent()
              for (var e = 0; e < content.GetElementsCount(); e++) {
                var part = content.GetElement(e)
                if (!part.GetAllContentControls) continue
                part.GetAllContentControls().forEach(function (control) {
                  tags.push(control.GetTag())
                })
              }
            }
          }
          return tags
        }
        return {
          claves: sheet.GetAllContentControls().map(function (control) {
            return control.GetTag()
          }),
          tablas: sheet.GetAllTables().map(function (table) {
            return { titulo: table.GetTableTitle(), claves: tagsOf(table) }
          }),
        }
      },
      false,
      false,
      function (found) {
        if (!found || !found.claves) return
        talk({
          campos: "inventario",
          claves: keysOf(found.claves),
          tablas: found.tablas.map(function (table) {
            return { titulo: keyOfTag(table.titulo), claves: keysOf(table.claves) }
          }),
        })
      },
    )
  }

  var lastSelection = ""
  var selecting = 0

  var selection = function () {
    if (inserting) return
    plugin.callCommand(
      function () {
        var sheet = Api.GetDocument()
        var control = sheet.GetCurrentContentControl()
        var paragraph = sheet.GetCurrentParagraph()
        var table = paragraph && paragraph.GetParentTable ? paragraph.GetParentTable() : null
        var found = { tag: control ? control.GetTag() : "", tabla: null }
        if (!table) return found
        var tags = []
        for (var r = 0; r < table.GetRowsCount(); r++) {
          var row = table.GetRow(r)
          for (var c = 0; c < row.GetCellsCount(); c++) {
            var content = row.GetCell(c).GetContent()
            for (var e = 0; e < content.GetElementsCount(); e++) {
              var part = content.GetElement(e)
              if (!part.GetAllContentControls) continue
              part.GetAllContentControls().forEach(function (inside) {
                tags.push(inside.GetTag())
              })
            }
          }
        }
        found.tabla = { titulo: table.GetTableTitle(), claves: tags }
        return found
      },
      false,
      false,
      function (found) {
        if (!found || found.tag === undefined) return
        var message = {
          campos: "seleccion",
          clave: keyOfTag(found.tag),
          tabla: found.tabla ? { titulo: keyOfTag(found.tabla.titulo), claves: keysOf(found.tabla.claves) } : null,
        }
        var written = JSON.stringify(message)
        if (written === lastSelection) return
        lastSelection = written
        talk(message)
      },
    )
  }

  var selectionSoon = function () {
    clearTimeout(selecting)
    selecting = setTimeout(selection, 150)
  }

  var goTo = function (clave) {
    window.Asc.scope.ir = JSON.stringify({ clave: clave })
    plugin.callCommand(
      function () {
        var sheet = Api.GetDocument()
        var found = sheet.GetContentControlsByTag(Asc.scope.ir)
        if (found && found.length) return found[0].Select()
        var tables = sheet.GetAllTables().filter(function (table) {
          return table.GetTableTitle() === Asc.scope.ir
        })
        if (!tables.length) return
        var first = tables[0].GetRow(0).GetCell(0).GetContent().GetElement(0)
        if (first && first.Select) first.Select()
      },
      false,
      true,
    )
  }

  var redraw = function (clave) {
    var field = fields.filter(function (one) {
      return one.clave === clave && one.tabla
    })[0]
    if (!field) return
    inserting = true
    window.Asc.scope.campo = { clave: JSON.stringify({ clave: field.clave }), espacio: ICON_ROOM, escrito: "", tabla: field.tabla, reemplazar: field.clave, glifos: glyphsOf(field.tipos) }
    plugin.callCommand(tableCommand, false, true, function (done) {
      inserting = false
      talk({ campos: "redibujado", clave: clave, hecho: done !== false })
      inventory()
      selectionSoon()
    })
  }

  var accept = function () {
    var option = options()[chosen]
    var field = fields.filter(function (one) {
      return option && one.clave === option.dataset.clave
    })[0]
    hide()
    if (field) (field.tabla ? insertTable : field.imagen ? insertImage : insert)(field, typed)
  }

  plugin.init = function () {
    window.top.postMessage({ campos: "pide" }, window.location.origin)
  }

  plugin.button = function () {}

  plugin.event_onTargetPositionChanged = function () {
    selectionSoon()
  }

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
    if (event.data.campos === "inventario") inventory()
    if (event.data.campos === "ir") goTo(String(event.data.clave))
    if (event.data.campos === "redibujar") redraw(String(event.data.clave))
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

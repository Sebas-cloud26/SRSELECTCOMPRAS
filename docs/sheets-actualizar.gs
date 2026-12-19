/**
 * SR Select Shop · Actualizar el Sheets al momento
 *
 * Qué hace: Google guarda en memoria (~1 hora) lo que trae IMPORTDATA.
 * Este código le agrega a cada dirección un número distinto (&t=...) para
 * obligar a Google a traer los datos nuevos. No toca su clave: la lee de
 * las mismas fórmulas que usted ya pegó.
 *
 * Cómo se instala: ver docs/sheets-actualizar.md (o las instrucciones del chat).
 */

var MINUTOS_AUTO = 5; // cada cuántos minutos se actualiza solo (1, 5, 10, 15 o 30)

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('SR Select')
    .addItem('Actualizar ahora', 'actualizarDesdeMenu')
    .addSeparator()
    .addItem('Activar actualización automática', 'activarAutomatico')
    .addItem('Desactivar actualización automática', 'desactivarAutomatico')
    .addToUi();
}

function actualizarAhora() {
  var libro = SpreadsheetApp.getActiveSpreadsheet();
  var marca = String(new Date().getTime());
  var cambiadas = 0;

  libro.getSheets().forEach(function (hoja) {
    var filas = Math.min(hoja.getMaxRows(), 40);
    var cols = Math.min(hoja.getMaxColumns(), 20);
    var rango = hoja.getRange(1, 1, filas, cols);
    var formulas = rango.getFormulas();

    for (var f = 0; f < formulas.length; f++) {
      for (var c = 0; c < formulas[f].length; c++) {
        var formula = formulas[f][c];
        if (!formula || formula.toUpperCase().indexOf('IMPORTDATA') === -1) continue;
        var nueva = formula.replace(/"(https?:\/\/[^"]*srselectshop[^"]*)"/i, function (_, url) {
          url = url.replace(/([?&])t=\d+&?/g, '$1').replace(/[?&]$/, '');
          return '"' + url + (url.indexOf('?') === -1 ? '?' : '&') + 't=' + marca + '"';
        });
        if (nueva !== formula) {
          hoja.getRange(f + 1, c + 1).setFormula(nueva);
          cambiadas++;
        }
      }
    }
  });

  // Que la primera columna de Ventas y Gastos se vea como fecha (19/12/2026)
  ['Ventas', 'Gastos'].forEach(function (nombre) {
    var h = libro.getSheetByName(nombre);
    if (h) h.getRange(2, 1, h.getMaxRows() - 1, 1).setNumberFormat('dd/mm/yyyy');
  });

  SpreadsheetApp.flush();
  return cambiadas;
}

function actualizarDesdeMenu() {
  var n = actualizarAhora();
  SpreadsheetApp.getActive().toast('Listo: ' + n + ' tablas actualizadas', 'SR Select', 5);
}

function activarAutomatico() {
  desactivarAutomatico();
  var t = ScriptApp.newTrigger('actualizarAhora').timeBased();
  if (MINUTOS_AUTO === 1) t.everyMinutes(1);
  else t.everyMinutes(MINUTOS_AUTO);
  t.create();
  SpreadsheetApp.getActive().toast('Se actualizará solo cada ' + MINUTOS_AUTO + ' minutos', 'SR Select', 6);
}

function desactivarAutomatico() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'actualizarAhora') ScriptApp.deleteTrigger(t);
  });
}

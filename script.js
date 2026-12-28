
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js";
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";


import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  where
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCPAbhiyjzfCoudPeLIumEzOWIAEbj1j-Q",
  authDomain: "control-diabetes-9f5ef.firebaseapp.com",
  projectId: "control-diabetes-9f5ef",
  storageBucket: "control-diabetes-9f5ef.firebasestorage.app",
  messagingSenderId: "243193178925",
  appId: "1:243193178925:web:2b73b72a95321045b001a4"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const pageName = document.body.dataset.page;
const privatePage = document.querySelector("#private-page");
const authForm = document.querySelector("#auth-form");
const authEmailInput = document.querySelector("#auth-email");
const authPasswordInput = document.querySelector("#auth-password");
const authStatus = document.querySelector("#auth-status");
const createAccountButton = document.querySelector("#create-account-button");
const resetPasswordButton = document.querySelector("#reset-password-button");
const logoutButton = document.querySelector("#logout-button");
const form = document.querySelector("#glucose-form");
const timeInput = document.querySelector("#hora");
const dateInput = document.querySelector("#fecha");
const glucoseInput = document.querySelector("#glicemia");
const reasonInput = document.querySelector("#motivo");
const recommendedDoseOutput = document.querySelector("#dosis-recomendada");
const suppliedDoseInput = document.querySelector("#dosis-suministrada");
const historyBody = document.querySelector("#history-body");
const historyStatus = document.querySelector("#history-status");
const historyEditor = document.querySelector("#history-editor");
const historyEditForm = document.querySelector("#history-edit-form");
const historyEditStatus = document.querySelector("#history-edit-status");
const historyEditSaveButton = document.querySelector("#history-edit-save");
const historyEditCancelButton = document.querySelector("#history-edit-cancel");
const formStatus = document.querySelector("#form-status");
const pageStatus = document.querySelector("#page-status");
const saveButton = document.querySelector("#save-button");
const alertScheduleForm = document.querySelector("#alert-schedule-form");
const alertStatus = document.querySelector("#alert-status");
const savedSchedulesBody = document.querySelector("#saved-schedules-body");
let stopWatchingHistory;
let initializedUserId;

const enlacesModulosDiabetes = document.querySelectorAll(
  '.private-nav a[href="./registro-glicemias.html"], .private-nav a[href="./historial.html"]'
);
for (const enlace of enlacesModulosDiabetes) {
  enlace.addEventListener("click", (event) => {
    if (enlace.getAttribute("aria-disabled") === "true") {
      event.preventDefault();
    }
  });
}

function diagnosticoEsDiabetes(diagnostico) {
  return typeof diagnostico === "string" && diagnostico.toLowerCase().includes("diabetes");
}

function actualizarAccesoModulosDiabetes(habilitado) {
  for (const enlace of enlacesModulosDiabetes) {
    if (habilitado) {
      enlace.removeAttribute("aria-disabled");
      enlace.removeAttribute("tabindex");
      enlace.removeAttribute("title");
    } else {
      enlace.setAttribute("aria-disabled", "true");
      enlace.tabIndex = -1;
      enlace.title = "Registra un medicamento para diabetes para habilitar este módulo.";
    }
  }

  if (pageStatus) {
    pageStatus.textContent = habilitado
      ? ""
      : "Registra un medicamento con un diagnóstico que incluya “diabetes” para habilitar Registro e Historial.";
  }
}

async function usuarioTieneMedicamentoParaDiabetes(uid) {
  const snapshot = await getDocs(
    query(collection(db, "prescripciones"), where("ownerId", "==", uid))
  );
  return snapshot.docs.some((documento) => {
    const prescripcion = documento.data();
    return diagnosticoEsDiabetes(prescripcion.diagnostico ?? prescripcion.Diagnostico);
  });
}








let tablaDosis = [];

async function cargarTablaDosis() {
  const snapshot = await getDocs(collection(db, "tabla_dosis"));

  tablaDosis = snapshot.docs.map((documento) => documento.data());

  if (tablaDosis.length !== 9) {
    throw new Error("La tabla de dosis está incompleta.");
  }
}

function consultarDosis(glicemia) {
  if (
    !Number.isFinite(glicemia) ||
    !Number.isInteger(glicemia) ||
    glicemia < 0 ||
    tablaDosis.length !== 9
  ) {
    return null;
  }

  const rango = tablaDosis.find((registro) => {
    return (
      glicemia >= registro.glicemia_min &&
      (
        registro.glicemia_max === null ||
        glicemia <= registro.glicemia_max
      )
    );
  });

  return rango ? rango.dosis : null;
}









const authErrorMessages = {
  "auth/email-already-in-use": "Ese correo ya tiene una cuenta.",
  "auth/invalid-credential": "El correo o la contraseña no son correctos.",
  "auth/invalid-email": "El formato del correo no es válido.",
  "auth/operation-not-allowed": "Activa el proveedor Correo electrónico/contraseña en Firebase Authentication.",
  "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
  "auth/too-many-requests": "Hubo demasiados intentos. Espera un momento e inténtalo de nuevo.",
  "auth/user-not-found": "No existe una cuenta con ese correo.",
  "auth/wrong-password": "El correo o la contraseña no son correctos."
};

function getErrorMessage(error) {
  return authErrorMessages[error.code] ?? `Ocurrió un error (${error.code ?? error.message}).`;
}

async function runAuthAction(action, successMessage) {
  authStatus.textContent = "";
  createAccountButton.disabled = true;
  resetPasswordButton.disabled = true;
  authForm.querySelector('button[type="submit"]').disabled = true;

  try {
    await action();
    authStatus.textContent = successMessage;
  } catch (error) {
    authStatus.textContent = getErrorMessage(error);
  } finally {
    createAccountButton.disabled = false;
    resetPasswordButton.disabled = false;
    authForm.querySelector('button[type="submit"]').disabled = false;
  }
}

function setDeviceDateTime() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");

  dateInput.value = `${year}-${month}-${day}`;
  timeInput.value = `${hours}:${minutes}`;
}

function isValid24HourTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function formatDate(dateValue) {
  const [year, month, day] = dateValue.split("-");
  return `${day}/${month}/${year}`;
}

function addHistoryRow(record) {
  const row = document.createElement("tr");

  const values = [
    record.hora,
    record.fecha,
    record.glicemia,
    record.motivo ?? "No especificado",
    record.dosisRecomendada !== undefined
      ? `${record.dosisRecomendada} un.`
      : "Registro anterior",
    record.dosisSuministrada
  ];

  for (const value of values) {
    const cell = document.createElement("td");
    cell.textContent = value;
    row.append(cell);
  }

  const actionsCell = document.createElement("td");
  actionsCell.className = "history-actions";
  const editButton = document.createElement("button");
  editButton.className = "secondary-button";
  editButton.type = "button";
  editButton.dataset.action = "edit";
  editButton.dataset.recordId = record.id;
  editButton.textContent = "Editar";
  const deleteButton = document.createElement("button");
  deleteButton.className = "history-delete-button";
  deleteButton.type = "button";
  deleteButton.dataset.action = "delete";
  deleteButton.dataset.recordId = record.id;
  deleteButton.textContent = "Eliminar";
  actionsCell.append(editButton, deleteButton);
  row.append(actionsCell);
  historyBody.append(row);
}

function renderHistory(snapshot) {
  historyBody.replaceChildren();

  if (snapshot.empty) {
    const row = document.createElement("tr");
    row.className = "empty-row";
    const cell = document.createElement("td");
    cell.colSpan = 7;
    cell.textContent = "Aún no hay registros.";
    row.append(cell);
    historyBody.append(row);
    return;
  }

  const documents = [...snapshot.docs].sort((left, right) => {
    const leftTime = left.data().createdAt?.toMillis() ?? 0;
    const rightTime = right.data().createdAt?.toMillis() ?? 0;
    return rightTime - leftTime;
  });

  for (const documentSnapshot of documents) {
    addHistoryRow({ ...documentSnapshot.data(), id: documentSnapshot.id });
  }
}

function closeHistoryEditor() {
  historyEditForm.reset();
  historyEditor.hidden = true;
  historyEditStatus.textContent = "";
  historyEditStatus.classList.remove("med-status-error");
  historyEditForm.dataset.recordId = "";
}

function openHistoryEditor(recordId, record) {
  historyEditForm.dataset.recordId = recordId;
  historyEditForm.elements.namedItem("hora").value = record.hora ?? "";
  const [day, month, year] = String(record.fecha ?? "").split("/");
  historyEditForm.elements.namedItem("fecha").value =
    year && month && day ? `${year}-${month}-${day}` : "";
  historyEditForm.elements.namedItem("glicemia").value = record.glicemia ?? "";
  historyEditForm.elements.namedItem("dosisRecomendada").value =
    record.dosisRecomendada ?? "";
  historyEditForm.elements.namedItem("dosisSuministrada").value =
    record.dosisSuministrada ?? "";

  const reasonSelect = historyEditForm.elements.namedItem("motivo");
  const reason = record.motivo ?? "Ayunas";
  if (![...reasonSelect.options].some((option) => option.value === reason)) {
    const option = document.createElement("option");
    option.value = reason;
    option.textContent = reason;
    reasonSelect.append(option);
  }
  reasonSelect.value = reason;
  historyEditStatus.textContent = "";
  historyEditStatus.classList.remove("med-status-error");
  historyEditor.hidden = false;
  historyEditor.scrollIntoView({ behavior: "smooth", block: "start" });
}

historyBody?.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action][data-record-id]");
  if (!button) return;

  const recordId = button.dataset.recordId;
  let recordSnapshot;
  try {
    recordSnapshot = await getDoc(doc(db, "tabla_Registro_historico", recordId));
  } catch (error) {
    historyStatus.textContent = `No se pudo consultar el registro (${error.code ?? error.message}).`;
    return;
  }
  if (!recordSnapshot.exists()) {
    historyStatus.textContent = "El registro ya no existe.";
    return;
  }

  const record = recordSnapshot.data();
  if (record.ownerId !== auth.currentUser?.uid) {
    historyStatus.textContent = "No tienes permiso para modificar este registro.";
    return;
  }

  if (button.dataset.action === "edit") {
    openHistoryEditor(recordId, record);
    return;
  }

  if (!window.confirm("¿Eliminar este registro de glicemia? Esta acción no se puede deshacer.")) {
    return;
  }

  button.disabled = true;
  historyStatus.textContent = "";
  try {
    await deleteDoc(doc(db, "tabla_Registro_historico", recordId));
    if (historyEditForm.dataset.recordId === recordId) {
      closeHistoryEditor();
    }
    historyStatus.textContent = "Registro eliminado.";
  } catch (error) {
    historyStatus.textContent = `No se pudo eliminar el registro (${error.code ?? error.message}).`;
  } finally {
    button.disabled = false;
  }
});

historyEditCancelButton?.addEventListener("click", closeHistoryEditor);

historyEditForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const recordId = historyEditForm.dataset.recordId;
  const user = auth.currentUser;
  if (!recordId || !user) {
    historyEditStatus.textContent = "No se pudo identificar el registro o la cuenta activa.";
    historyEditStatus.classList.add("med-status-error");
    return;
  }

  const values = new FormData(historyEditForm);
  historyEditSaveButton.disabled = true;
  historyEditStatus.textContent = "Guardando cambios...";
  historyEditStatus.classList.remove("med-status-error");
  try {
    const recordRef = doc(db, "tabla_Registro_historico", recordId);
    const recordSnapshot = await getDoc(recordRef);
    if (!recordSnapshot.exists() || recordSnapshot.data().ownerId !== user.uid) {
      throw new Error("No se encontró el registro en la cuenta activa.");
    }

    const recommendedDose = String(values.get("dosisRecomendada")).trim();
    await updateDoc(recordRef, {
      hora: String(values.get("hora")),
      fecha: formatDate(String(values.get("fecha"))),
      glicemia: Number(values.get("glicemia")),
      motivo: String(values.get("motivo")),
      dosisRecomendada: recommendedDose ? Number(recommendedDose) : deleteField(),
      dosisSuministrada: Number(values.get("dosisSuministrada"))
    });
    closeHistoryEditor();
    historyStatus.textContent = "Cambios guardados.";
  } catch (error) {
    historyEditStatus.textContent = `No se pudieron guardar los cambios (${error.code ?? error.message}).`;
    historyEditStatus.classList.add("med-status-error");
  } finally {
    historyEditSaveButton.disabled = false;
  }
});

function watchHistory(user) {
  const recordsQuery = query(
    collection(db, "tabla_Registro_historico"),
    where("ownerId", "==", user.uid)
  );

  stopWatchingHistory = onSnapshot(
    recordsQuery,
    renderHistory,
    (error) => {
      historyStatus.textContent = `No se pudo cargar el historial de Firestore (${error.code ?? error.message}).`;
    }
  );
}

async function saveAlertSetting(scheduleKey, scheduleName) {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Inicia sesión antes de guardar los horarios.");
  }

  const input = alertScheduleForm.elements.namedItem(scheduleKey);
  const timeValue = input.value.trim();
  if (!isValid24HourTime(timeValue)) {
    throw new Error(`Ingresa una hora válida para ${scheduleName} en formato 24 horas (HH:MM).`);
  }
  input.value = timeValue;

  await setDoc(doc(db, "tabla_Alertas", user.uid), {
    ownerId: user.uid,
    horarios: {
      [scheduleKey]: timeValue
    },
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    fcmToken: null,
    enabled: false,
    updatedAt: serverTimestamp()
  }, { merge: true });
}

function updateSavedSchedules(horarios, replaceAll = false) {
  savedSchedulesBody.querySelectorAll("[data-saved-schedule]").forEach((cell) => {
    const scheduleKey = cell.dataset.savedSchedule;
    if (replaceAll || Object.prototype.hasOwnProperty.call(horarios, scheduleKey)) {
      cell.textContent = horarios[scheduleKey] || "Sin guardar";
    }
  });
}

async function loadAlertSettings(user) {
  const settingsSnapshot = await getDoc(doc(db, "tabla_Alertas", user.uid));
  if (auth.currentUser?.uid !== user.uid) {
    return;
  }

  const horarios = settingsSnapshot.exists()
    ? settingsSnapshot.data().horarios ?? {}
    : {};

  alertScheduleForm.elements.namedItem("ayunas").value = horarios.ayunas ?? "";
  alertScheduleForm.elements.namedItem("antesAlmuerzo").value = horarios.antesAlmuerzo ?? "";
  alertScheduleForm.elements.namedItem("antesCena").value = horarios.antesCena ?? "";
  alertScheduleForm.elements.namedItem("onDemand").value = horarios.onDemand ?? "";
  updateSavedSchedules(horarios, true);
}

if (alertScheduleForm) {
  alertScheduleForm.querySelectorAll("[data-save-schedule]").forEach((button) => {
    button.addEventListener("click", async () => {
      const scheduleKey = button.dataset.saveSchedule;
      const row = button.closest("tr");
      const scheduleName = row.querySelector("label").textContent;

      button.disabled = true;
      alertStatus.textContent = "";

      try {
        await saveAlertSetting(scheduleKey, scheduleName);
        updateSavedSchedules({ [scheduleKey]: alertScheduleForm.elements.namedItem(scheduleKey).value });
        alertStatus.textContent = `Horario de ${scheduleName} guardado. Las alertas push todavía no están activas.`;
      } catch (error) {
        alertStatus.textContent = `No se pudo guardar el horario de ${scheduleName} (${error.code ?? error.message}).`;
      } finally {
        button.disabled = false;
      }
    });
  });
}

if (glucoseInput) {
  glucoseInput.addEventListener("input", () => {
    const glicemia = Number(glucoseInput.value);

    if (glucoseInput.value.trim() === "") {
      recommendedDoseOutput.textContent = "No disponible";
      return;
    }

    const dosis = consultarDosis(glicemia);

    recommendedDoseOutput.textContent =
      dosis === null ? "Lectura inválida" : `${dosis} unidades`;
  });
}






if (authForm && createAccountButton && resetPasswordButton) {
  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await runAuthAction(
      () => signInWithEmailAndPassword(auth, authEmailInput.value, authPasswordInput.value),
      "Sesión iniciada."
    );
  });

  createAccountButton.addEventListener("click", async () => {
    if (!authForm.reportValidity()) {
      return;
    }

    await runAuthAction(
      () => createUserWithEmailAndPassword(auth, authEmailInput.value, authPasswordInput.value),
      "Cuenta creada."
    );
  });

  resetPasswordButton.addEventListener("click", async () => {
    if (!authEmailInput.value || !authEmailInput.checkValidity()) {
      authEmailInput.reportValidity();
      return;
    }

    await runAuthAction(
      () => sendPasswordResetEmail(auth, authEmailInput.value),
      "Si existe una cuenta para ese correo, recibirás instrucciones para restablecer la contraseña."
    );
  });
}

if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    try {
      await signOut(auth);
    } catch (error) {
      pageStatus.textContent = `No se pudo cerrar la sesión (${error.code ?? error.message}).`;
    }
  });
}

if (form) {
  form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const user = auth.currentUser;
  if (!user) {
    formStatus.textContent = "Inicia sesión antes de guardar un registro.";
    return;
  }

  saveButton.disabled = true;
  formStatus.textContent = "";

  try {
 const glicemia = Number(glucoseInput.value);
const dosisRecomendada = consultarDosis(glicemia);

if (dosisRecomendada === null) {
  formStatus.textContent = "No se puede guardar: glicemia inválida o tabla de dosis no disponible.";
  return;
}

await addDoc(collection(db, "tabla_Registro_historico"), {
  hora: timeInput.value,
  fecha: formatDate(dateInput.value),
  glicemia: glicemia,
  motivo: reasonInput.value,
  dosisRecomendada: dosisRecomendada,
  dosisSuministrada: Number(suppliedDoseInput.value),
  ownerId: user.uid,
  createdAt: serverTimestamp()
});

    form.reset();
    setDeviceDateTime();
    formStatus.textContent = "Registro guardado en Firestore.";
  } catch (error) {
    formStatus.textContent = `No se pudo guardar el registro (${error.code ?? error.message}).`;
  } finally {
    saveButton.disabled = false;
  }
  });
}

// ==========================================
// Módulo: Prescripción de Medicamentos
// ==========================================
const medForm = document.querySelector("#med-prescription-form");
const medDiagnosticoSelect = document.querySelector("#med-diagnostico");
const medDiagnosticoNuevoInput = document.querySelector("#med-diagnostico-nuevo");
const medMedicamentoField = document.querySelector("#med-medicamento-field");
const medMedicamentoSelect = document.querySelector("#med-medicamento");
const medMedicamentoNuevoInput = document.querySelector("#med-medicamento-nuevo");
const medComercialField = document.querySelector("#med-comercial-field");
const medComercialSelect = document.querySelector("#med-comercial");
const medComercialNuevoInput = document.querySelector("#med-comercial-nuevo");
const medGramajeField = document.querySelector("#med-gramaje-field");
const medGramajeSelect = document.querySelector("#med-gramaje");
const medGramajeNuevoInput = document.querySelector("#med-gramaje-nuevo");
const medCantidadField = document.querySelector("#med-cantidad-field");
const medCantidadSelect = document.querySelector("#med-cantidad");
const medCantidadNuevaInput = document.querySelector("#med-cantidad-nueva");
const medPresentacionField = document.querySelector("#med-presentacion-field");
const medPresentacionSelect = document.querySelector("#med-presentacion");
const medPresentacionNuevaInput = document.querySelector("#med-presentacion-nueva");
const medFrecuenciaContainer = document.querySelector("#med-frecuencia-container");
const medHoraContainer = document.querySelector("#med-hora-container");
const medFrecuenciaHorasInput = document.querySelector("#med-frecuencia-horas");
const medDuracionDiasInput = document.querySelector("#med-duracion-dias");
const medFechaInicioContainer = document.querySelector("#med-fecha-inicio-container");
const medFechaInicioInput = document.querySelector("#med-fecha-inicio");
const medHoraInicioInput = document.querySelector("#med-hora-inicio");
const medImagenInput = document.querySelector("#med-imagen");
const medSaveButton = document.querySelector("#med-save-button");
const medStatus = document.querySelector("#med-status");

let medCatalogoData = [];
let medDosisData = [];
let medCatalogosCargados = false;
const CUSTOM_CATALOG_VALUE = "__custom__";

function setMedStatus(message, isError = false) {
  medStatus.textContent = message;
  medStatus.classList.toggle("med-status-error", isError);
  medStatus.classList.toggle("med-status-success", message === "¡Guardado con éxito!");
}

function getMedSaveErrorMessage(error) {
  const errorMessages = {
    "permission-denied": "no tienes permisos para guardar la prescripción.",
    "unauthenticated": "tu sesión no está autenticada.",
    "unavailable": "el servicio de Firestore no está disponible. Revisa tu conexión.",
    "deadline-exceeded": "la operación tardó demasiado tiempo.",
    "resource-exhausted": "se excedió el límite disponible.",
    "cancelled": "la operación fue cancelada.",
    "invalid-argument": "los datos enviados no son válidos."
  };

  return errorMessages[error?.code] ?? error?.message ?? "ocurrió un error inesperado.";
}

function populateSelect(selectEl, items, getValue, getLabel, placeholder = "Seleccionar") {
  selectEl.replaceChildren();
  const defaultOption = document.createElement("option");
  defaultOption.value = "";
  defaultOption.textContent = placeholder;
  defaultOption.disabled = true;
  defaultOption.selected = true;
  selectEl.append(defaultOption);

  for (const item of items) {
    const option = document.createElement("option");
    option.value = getValue(item);
    option.textContent = getLabel(item);
    selectEl.append(option);
  }
}

function populateCatalogSelect(selectEl, items, getValue, getLabel) {
  populateSelect(selectEl, items, getValue, getLabel);
  const customOption = document.createElement("option");
  customOption.value = CUSTOM_CATALOG_VALUE;
  customOption.textContent = "Otro (ingresar manualmente)";
  selectEl.append(customOption);
}

function updateCustomInput(selectEl, inputEl) {
  const isCustom = selectEl.value === CUSTOM_CATALOG_VALUE;
  inputEl.hidden = !isCustom;
  if (!isCustom) {
    inputEl.value = "";
  }
}

function getCatalogValue(selectEl, inputEl) {
  return selectEl.value === CUSTOM_CATALOG_VALUE
    ? inputEl.value.trim()
    : selectEl.value.trim();
}

function updateMedVisibility() {
  const tieneDiagnostico = Boolean(medDiagnosticoSelect.value);
  const tieneMedicamento = Boolean(medMedicamentoSelect.value);
  const tieneComercial = Boolean(medComercialSelect.value);
  const tieneGramaje = Boolean(medGramajeSelect.value);
  const tieneCantidad = Boolean(medCantidadSelect.value);
  const tienePresentacion = Boolean(medPresentacionSelect.value);

  medMedicamentoField.hidden = !tieneDiagnostico;
  medComercialField.hidden = !tieneMedicamento;
  medGramajeField.hidden = !tieneComercial;
  medCantidadField.hidden = !tieneGramaje;
  medPresentacionField.hidden = !tieneCantidad;
  medFrecuenciaContainer.hidden = !tienePresentacion;
  medFechaInicioContainer.hidden = !tienePresentacion;
  medHoraContainer.hidden = !tienePresentacion;
}

function resetDesdeMedicamento() {
  medMedicamentoNuevoInput.value = "";
  medMedicamentoNuevoInput.hidden = true;
  populateCatalogSelect(medMedicamentoSelect, [], () => "", () => "");
  medMedicamentoSelect.value = "";
  resetDesdeComercial();
}

function resetDesdeComercial() {
  medComercialNuevoInput.value = "";
  medComercialNuevoInput.hidden = true;
  populateCatalogSelect(medComercialSelect, [], () => "", () => "");
  medComercialSelect.value = "";
  resetDesdeGramaje();
}

function resetDesdeGramaje() {
  medGramajeNuevoInput.value = "";
  medGramajeNuevoInput.hidden = true;
  populateCatalogSelect(medGramajeSelect, [], () => "", () => "");
  medGramajeSelect.value = "";
  resetDesdeCantidad();
}

function resetDesdeCantidad() {
  medCantidadSelect.value = "";
  medCantidadNuevaInput.value = "";
  medCantidadNuevaInput.hidden = true;
  resetDesdePresentacion();
}

function resetDesdePresentacion() {
  medPresentacionNuevaInput.value = "";
  medPresentacionNuevaInput.hidden = true;
  populateCatalogSelect(medPresentacionSelect, [], () => "", () => "");
  medPresentacionSelect.value = "";
  medFrecuenciaHorasInput.value = "";
  medDuracionDiasInput.value = "";
  medFechaInicioInput.value = fechaLocalISO(new Date());
  medHoraInicioInput.value = "";
  updateMedVisibility();
}

function resetMedFormCompleto() {
  medDiagnosticoSelect.value = "";
  medDiagnosticoNuevoInput.value = "";
  medDiagnosticoNuevoInput.hidden = true;
  if (medImagenInput) {
    medImagenInput.value = "";
  }
  resetDesdeMedicamento();
}

async function cargarCatalogosMedicamentos() {
  if (medCatalogosCargados) return;

  const [diagRes, dosisRes, medicamentosCompartidos, dosisCompartidas] = await Promise.all([
    fetch("./assets/Diagnostico.json"),
    fetch("./assets/Dosis.json"),
    getDocs(collection(db, "catalogo_medicamentos")),
    getDocs(collection(db, "catalogo_dosis"))
  ]);

  if (!diagRes.ok || !dosisRes.ok) {
    throw new Error("No se pudieron cargar Diagnostico.json o Dosis.json.");
  }

  const diagJson = await diagRes.json();
  const dosisJson = await dosisRes.json();
  const diagnosticosLocales = diagJson.Diagnostico;
  if (
    !Array.isArray(diagnosticosLocales) ||
    diagnosticosLocales.some(
      (diagnostico) =>
        !Array.isArray(diagnostico.Medicamentos) ||
        diagnostico.Medicamentos.some((medicamento) => !Array.isArray(medicamento.Gramajes))
    )
  ) {
    throw new Error("El formato de Diagnostico.json no es válido.");
  }
  const dosisLocal = dosisJson.Dosis;
  if (!Array.isArray(dosisLocal?.Cantidades) || !Array.isArray(dosisLocal?.Presentaciones)) {
    throw new Error("El formato de Dosis.json no es válido.");
  }

  medCatalogoData = [
    ...diagnosticosLocales.flatMap(({ Diagnostico, Medicamentos }) =>
      Medicamentos.flatMap(
        ({ "Nombre Medicamento": nombreMedicamento, "Nombre comercial": nombreComercial, Gramajes }) =>
          Gramajes.map((gramaje) => ({
            Diagnostico,
            "Nombre Medicamento": nombreMedicamento,
            "Nombre comercial": nombreComercial,
            gramaje
          }))
      )
    ),
    ...medicamentosCompartidos.docs.map((documento) => documento.data())
  ];
  medDosisData = [
    ...dosisLocal.Cantidades.flatMap((Cantidad) =>
      dosisLocal.Presentaciones.map((presentacion) => ({ Cantidad, presentacion }))
    ),
    ...dosisCompartidas.docs.map((documento) => documento.data())
  ];

  actualizarOpcionesCatalogo();
  medCatalogosCargados = true;
  updateMedVisibility();
}

function actualizarOpcionesCatalogo() {
  const diagnosticosUnicos = [...new Set(medCatalogoData.map((item) => item.Diagnostico))];
  populateCatalogSelect(
    medDiagnosticoSelect,
    diagnosticosUnicos,
    (d) => d,
    (d) => d
  );

  const cantidadesUnicas = [...new Set(medDosisData.map((item) => item.Cantidad))];
  populateCatalogSelect(
    medCantidadSelect,
    cantidadesUnicas,
    (c) => c,
    (c) => c
  );
}

if (medForm) {
medFechaInicioInput.value = fechaLocalISO(new Date());

medDiagnosticoSelect.addEventListener("change", () => {
  updateCustomInput(medDiagnosticoSelect, medDiagnosticoNuevoInput);
  resetDesdeMedicamento();
  const diagSeleccionado = medDiagnosticoSelect.value;

  const medicamentosFiltrados = medCatalogoData
    .filter((item) => item.Diagnostico === diagSeleccionado)
    .map((item) => ({
      nombre: item["Nombre Medicamento"],
      comercial: item["Nombre comercial"]
    }))
    .filter((item) => item.nombre)
    .filter(
      (item, index, arr) => index === arr.findIndex((other) => other.nombre === item.nombre)
    );

  populateCatalogSelect(
    medMedicamentoSelect,
    medicamentosFiltrados,
    (m) => m.nombre,
    (m) => m.nombre
  );
  updateMedVisibility();
});

medMedicamentoSelect.addEventListener("change", () => {
  updateCustomInput(medMedicamentoSelect, medMedicamentoNuevoInput);
  resetDesdeComercial();
  const diagSeleccionado = medDiagnosticoSelect.value;
  const medSeleccionado = medMedicamentoSelect.value;

  const comercialesFiltrados = [
    ...new Set(
      medCatalogoData
        .filter(
          (item) =>
            item.Diagnostico === diagSeleccionado &&
            item["Nombre Medicamento"] === medSeleccionado
        )
        .map((item) => item["Nombre comercial"])
        .filter(Boolean)
    )
  ];

  populateCatalogSelect(
    medComercialSelect,
    comercialesFiltrados,
    (comercial) => comercial,
    (comercial) => comercial
  );
  updateMedVisibility();
});

medComercialSelect.addEventListener("change", () => {
  updateCustomInput(medComercialSelect, medComercialNuevoInput);
  resetDesdeGramaje();
  const diagSeleccionado = medDiagnosticoSelect.value;
  const medSeleccionado = medMedicamentoSelect.value;
  const comercialSeleccionado = medComercialSelect.value;

  const gramajesFiltrados = [
    ...new Set(
      medCatalogoData
        .filter(
          (item) =>
            item.Diagnostico === diagSeleccionado &&
            item["Nombre Medicamento"] === medSeleccionado &&
            item["Nombre comercial"] === comercialSeleccionado
        )
        .map((item) => item.gramaje)
        .filter(Boolean)
    )
  ];

  populateCatalogSelect(
    medGramajeSelect,
    gramajesFiltrados,
    (g) => g,
    (g) => g
  );
  updateMedVisibility();
});

medGramajeSelect.addEventListener("change", () => {
  updateCustomInput(medGramajeSelect, medGramajeNuevoInput);
  resetDesdeCantidad();
  updateMedVisibility();
});

medCantidadSelect.addEventListener("change", () => {
  updateCustomInput(medCantidadSelect, medCantidadNuevaInput);
  resetDesdePresentacion();
  const cantSeleccionada = medCantidadSelect.value;

  const presentacionesFiltradas = [
    ...new Set(
      medDosisData
        .filter((item) => item.Cantidad === cantSeleccionada)
        .map((item) => item.presentacion)
        .filter(Boolean)
    )
  ];

  populateCatalogSelect(
    medPresentacionSelect,
    presentacionesFiltradas,
    (p) => p,
    (p) => p
  );
  updateMedVisibility();
});

medPresentacionSelect.addEventListener("change", () => {
  updateCustomInput(medPresentacionSelect, medPresentacionNuevaInput);
  updateMedVisibility();
});

medFrecuenciaHorasInput.addEventListener("input", () => {
  const freq = Number(medFrecuenciaHorasInput.value);
  if (!Number.isFinite(freq) || freq <= 0) {
    medDuracionDiasInput.value = "";
  }
});

function leerArchivoComoDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.readAsDataURL(file);
  });
}

medForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const user = auth.currentUser;
  if (!user) {
    setMedStatus("Inicia sesión antes de guardar una prescripción.", true);
    return;
  }

  const frecuencia = Number(medFrecuenciaHorasInput.value);
  const duracion = Number(medDuracionDiasInput.value);
  const fechaInicio = medFechaInicioInput.value;
  const horaInicio = medHoraInicioInput.value;
  const horaValida = isValid24HourTime(horaInicio);
  const diagnostico = getCatalogValue(medDiagnosticoSelect, medDiagnosticoNuevoInput);
  const medicamento = getCatalogValue(medMedicamentoSelect, medMedicamentoNuevoInput);
  const nombreComercial = getCatalogValue(medComercialSelect, medComercialNuevoInput);
  const gramaje = getCatalogValue(medGramajeSelect, medGramajeNuevoInput);
  const cantidad = getCatalogValue(medCantidadSelect, medCantidadNuevaInput);
  const presentacion = getCatalogValue(medPresentacionSelect, medPresentacionNuevaInput);

  if (
    !diagnostico ||
    !medicamento ||
    !nombreComercial ||
    !gramaje ||
    !cantidad ||
    !presentacion ||
    !Number.isFinite(frecuencia) || frecuencia <= 0 ||
    !Number.isFinite(duracion) || duracion <= 0 ||
    !parseFechaISO(fechaInicio) ||
    !horaValida
  ) {
    setMedStatus("Completa todos los campos con valores válidos.", true);
    return;
  }

  medSaveButton.disabled = true;
  medSaveButton.textContent = "Guardando...";
  setMedStatus("Guardando prescripción...");

  try {
    const medicationEntry = {
      Diagnostico: diagnostico,
      "Nombre Medicamento": medicamento,
      "Nombre comercial": nombreComercial,
      gramaje
    };
    const doseEntry = { Cantidad: cantidad, presentacion };
    const isNewMedication = !medCatalogoData.some((item) =>
      ["Diagnostico", "Nombre Medicamento", "Nombre comercial", "gramaje"].every(
        (key) => String(item[key] ?? "").trim().toLocaleLowerCase() ===
          String(medicationEntry[key] ?? "").trim().toLocaleLowerCase()
      )
    );
    const isNewDose = !medDosisData.some((item) =>
      ["Cantidad", "presentacion"].every(
        (key) => String(item[key] ?? "").trim().toLocaleLowerCase() ===
          String(doseEntry[key] ?? "").trim().toLocaleLowerCase()
      )
    );

    const batch = writeBatch(db);
    batch.set(doc(collection(db, "prescripciones")), {
      diagnostico,
      medicamento,
      nombreMedicamento: medicamento,
      nombreComercial,
      gramaje,
      cantidad,
      presentacion,
      frecuencia,
      duracion,
      fechaInicio,
      horaInicio,
      ownerId: user.uid,
      uid: user.uid,
      createdAt: serverTimestamp()
    });
    if (isNewMedication) {
      batch.set(doc(collection(db, "catalogo_medicamentos")), {
        ...medicationEntry,
        ownerId: user.uid,
        createdAt: serverTimestamp()
      });
    }
    if (isNewDose) {
      batch.set(doc(collection(db, "catalogo_dosis")), {
        ...doseEntry,
        ownerId: user.uid,
        createdAt: serverTimestamp()
      });
    }
    await batch.commit();

    if (diagnosticoEsDiabetes(diagnostico)) {
      actualizarAccesoModulosDiabetes(true);
    }

    if (isNewMedication) {
      medCatalogoData.push(medicationEntry);
    }
    if (isNewDose) {
      medDosisData.push(doseEntry);
    }
    actualizarOpcionesCatalogo();

    const archivoImagen = medImagenInput?.files?.[0];
    if (archivoImagen) {
      const base64 = await leerArchivoComoDataUrl(archivoImagen);
      await addDoc(collection(db, "imagenes"), {
        ownerId: user.uid,
        uid: user.uid,
        imagenBase64: base64,
        createdAt: serverTimestamp()
      });
    }

    resetMedFormCompleto();
    setMedStatus("¡Guardado con éxito!");
  } catch (error) {
    console.error("Error al guardar prescripción:", error);
    setMedStatus(`No se ha podido guardar: ${getMedSaveErrorMessage(error)}`, true);
  } finally {
    medSaveButton.disabled = false;
    medSaveButton.textContent = "Guardar prescripción";
  }
});
}

// ==========================================
// Módulo: Ver Medicamentos
// ==========================================
const vermedUsuarioBanner = document.querySelector("#vermed-usuario-banner");
const vermedLista = document.querySelector("#vermed-lista");
const vermedStatus = document.querySelector("#vermed-status");
const vermedRefreshButton = document.querySelector("#vermed-refresh-button");
const vermedEditor = document.querySelector("#vermed-editor");
const vermedEditForm = document.querySelector("#vermed-edit-form");
const vermedEditStatus = document.querySelector("#vermed-edit-status");
const vermedEditSaveButton = document.querySelector("#vermed-edit-save");
const vermedEditCancelButton = document.querySelector("#vermed-edit-cancel");

let vermedPrescripciones = [];

function setVermedStatus(message, isError = false) {
  vermedStatus.textContent = message;
  vermedStatus.classList.toggle("med-status-error", isError);
}

function fechaLocalISO(fecha) {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`;
}

function parseFechaISO(fechaISO) {
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fechaISO ?? ""));
  if (!coincidencia) return null;

  const [year, month, day] = coincidencia.slice(1).map(Number);
  const fecha = new Date(0);
  fecha.setUTCHours(0, 0, 0, 0);
  fecha.setUTCFullYear(year, month - 1, day);
  if (
    fecha.getUTCFullYear() !== year ||
    fecha.getUTCMonth() !== month - 1 ||
    fecha.getUTCDate() !== day
  ) {
    return null;
  }
  return fecha;
}

function formatearFechaCorta(fechaISO) {
  const fecha = parseFechaISO(fechaISO);
  if (!fecha) return "";
  return `${String(fecha.getUTCDate()).padStart(2, "0")}-${String(fecha.getUTCMonth() + 1).padStart(2, "0")}-${String(fecha.getUTCFullYear()).slice(-2)}`;
}

function sumarDiasFecha(fechaISO, dias) {
  const fecha = parseFechaISO(fechaISO);
  if (!fecha) return "";
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, "0")}-${String(fecha.getUTCDate()).padStart(2, "0")}`;
}

function obtenerFechaInicioPrescripcion(prescripcion) {
  if (parseFechaISO(prescripcion.fechaInicio)) return prescripcion.fechaInicio;

  const fechaCreacion = prescripcion.createdAt?.toDate?.();
  return fechaLocalISO(
    fechaCreacion instanceof Date && Number.isFinite(fechaCreacion.getTime())
      ? fechaCreacion
      : new Date()
  );
}

function calcularHorarioDosis(fechaInicio, horaInicio, frecuencia, duracion) {
  const [horaStr, minutoStr] = String(horaInicio || "08:00").split(":");
  const hora = parseInt(horaStr, 10);
  const minuto = parseInt(minutoStr, 10);

  if (
    !parseFechaISO(fechaInicio) ||
    !Number.isInteger(hora) || hora < 0 || hora > 23 ||
    !Number.isInteger(minuto) || minuto < 0 || minuto > 59 ||
    !Number.isSafeInteger(frecuencia) || frecuencia <= 0 ||
    !Number.isSafeInteger(duracion) || duracion <= 0
  ) {
    return [];
  }

  const minutosInicio = hora * 60 + minuto;
  const minutosTratamiento = duracion * 24 * 60;
  const intervaloMinutos = frecuencia * 60;
  const totalDosis = Math.ceil(minutosTratamiento / intervaloMinutos);
  const horario = [];

  for (let indice = 0; indice < totalDosis; indice++) {
    const minutosDesdeInicio = indice * intervaloMinutos;
    const minutosAcumulados = minutosInicio + minutosDesdeInicio;
    const minutosDelDia = minutosAcumulados % (24 * 60);
    const diasDesdeInicio = Math.floor(minutosAcumulados / (24 * 60));
    horario.push({
      dia: diasDesdeInicio + 1,
      fecha: sumarDiasFecha(fechaInicio, diasDesdeInicio),
      hora: `${String(Math.floor(minutosDelDia / 60)).padStart(2, "0")}:${String(minutosDelDia % 60).padStart(2, "0")}`
    });
  }

  return horario;
}

function obtenerDosisVentana(horarioDosis, estadosDosis) {
  if (!horarioDosis.length) return [];

  const primerIndicePendiente = horarioDosis.findIndex(
    (_, index) => estadosDosis[index] !== "realizada"
  );
  const ultimoDia = horarioDosis[horarioDosis.length - 1].dia;
  const primerDiaVisible = primerIndicePendiente === -1
    ? Math.max(1, ultimoDia - 4)
    : horarioDosis[primerIndicePendiente].dia;
  const ultimoDiaVisible = primerDiaVisible + 4;

  return horarioDosis
    .map((dosis, index) => ({
      ...dosis,
      index,
      estado: estadosDosis[index] || "pendiente"
    }))
    .filter((dosis) => dosis.dia >= primerDiaVisible && dosis.dia <= ultimoDiaVisible);
}

function conservarEstadosDosis(horarioAnterior, estadosAnteriores, horarioNuevo) {
  const estadosPorHorario = new Map(
    horarioAnterior.map((dosis, index) => [
      `${dosis.fecha}|${dosis.hora}`,
      estadosAnteriores[index] || "pendiente"
    ])
  );

  return horarioNuevo.map((dosis) =>
    estadosPorHorario.get(`${dosis.fecha}|${dosis.hora}`) || "pendiente"
  );
}

async function cargarNombreUsuarioVermed(user) {
  const fallback = user.email || "Usuario sin email";
  vermedUsuarioBanner.textContent = `Usuario: ${fallback}`;

  try {
    const userDocRef = doc(db, "users", user.uid);
    const userDocSnap = await getDoc(userDocRef);
    if (userDocSnap.exists()) {
      const userData = userDocSnap.data();
      const nombre = userData.nombre ?? "";
      const apellido = userData.apellido ?? "";
      const fullName = `${nombre} ${apellido}`.trim();
      vermedUsuarioBanner.textContent = `Usuario: ${fullName || fallback}`;
    }
  } catch (error) {
    console.warn("No se pudo leer perfil en users/{uid}:", error);
  }
}

function renderVermedLista() {
  vermedLista.replaceChildren();

  if (!vermedPrescripciones.length) {
    const emptyMsg = document.createElement("p");
    emptyMsg.className = "notice notice-muted";
    emptyMsg.textContent = "No hay prescripciones registradas para este usuario.";
    vermedLista.append(emptyMsg);
    return;
  }

  vermedPrescripciones.forEach((p, pIndex) => {
    const itemCard = document.createElement("article");
    itemCard.className = "vermed-item-card";

    const diagP = document.createElement("p");
    diagP.className = "vermed-dato";
    diagP.textContent = `Diagnóstico: ${p.diagnostico ?? ""}`;

    const medP = document.createElement("p");
    medP.className = "vermed-dato";
    medP.textContent = `Medicamento: ${p.medicamento ?? ""}`;

    const dosisDestacada = document.createElement("p");
    dosisDestacada.className = "vermed-dato destacar2";
    dosisDestacada.textContent = `Dosis: ${p.cantidad ?? ""} ${p.presentacion ?? ""} de ${p.gramaje ?? ""}`;

    const comercialP = document.createElement("p");
    comercialP.className = "vermed-dato";
    comercialP.textContent = `Nombre comercial: ${p.nombreComercial ?? ""}`;

    const tratamientoAcciones = document.createElement("div");
    tratamientoAcciones.className = "vermed-tratamiento-acciones";
    const editTreatmentButton = document.createElement("button");
    editTreatmentButton.className = "secondary-button";
    editTreatmentButton.type = "button";
    editTreatmentButton.textContent = "Editar tratamiento";
    editTreatmentButton.addEventListener("click", () => abrirEditorVermed(p));
    const deleteTreatmentButton = document.createElement("button");
    deleteTreatmentButton.className = "vermed-btn-delete";
    deleteTreatmentButton.type = "button";
    deleteTreatmentButton.textContent = "Eliminar tratamiento";
    deleteTreatmentButton.addEventListener("click", () => eliminarTratamientoVermed(p, deleteTreatmentButton));
    tratamientoAcciones.append(editTreatmentButton, deleteTreatmentButton);

    itemCard.append(diagP, medP, comercialP, dosisDestacada, tratamientoAcciones);

    const dosisConfig = obtenerDosisVentana(p.horarioDosis, p.estadoDosis);

    dosisConfig.forEach((d) => {
      const estadoActual = d.estado;
      const row = document.createElement("div");
      row.className = "vermed-dosis-row";

      const info = document.createElement("div");
      info.className = "vermed-dosis-info";
      info.textContent = `Día ${formatearFechaCorta(d.fecha)}: ${d.hora} `;

      const badge = document.createElement("span");
      badge.className = `vermed-estado-badge ${estadoActual === "realizada" ? "is-realizada" : ""}`;
      badge.textContent = estadoActual;
      info.append(badge);

      const acciones = document.createElement("div");
      acciones.className = "vermed-acciones";

      const btnPend = document.createElement("button");
      btnPend.type = "button";
      btnPend.className = "vermed-btn-pend";
      btnPend.textContent = "Pend";
      btnPend.disabled = estadoActual === "realizada";
      btnPend.addEventListener("click", () => actualizarEstadoDosisVermed(pIndex, d.index, "pendiente"));

      const btnOk = document.createElement("button");
      btnOk.type = "button";
      btnOk.className = "vermed-btn-ok";
      btnOk.textContent = "OK";
      btnOk.disabled = estadoActual === "realizada";
      btnOk.addEventListener("click", () => actualizarEstadoDosisVermed(pIndex, d.index, "realizada"));

      acciones.append(btnPend, btnOk);
      row.append(info, acciones);
      itemCard.append(row);
    });

    if (p.imagenBase64) {
      const imgBox = document.createElement("div");
      imgBox.className = "vermed-imagen-box";

      const imgLabel = document.createElement("span");
      imgLabel.textContent = "Imagen:";

      const imgEl = document.createElement("img");
      imgEl.src = p.imagenBase64;
      imgEl.alt = "Imagen del medicamento";

      imgBox.append(imgLabel, imgEl);
      itemCard.append(imgBox);
    }

    const divider = document.createElement("hr");
    divider.className = "vermed-divider";
    itemCard.append(divider);

    vermedLista.append(itemCard);
  });
}

function cerrarEditorVermed() {
  vermedEditForm.reset();
  vermedEditForm.dataset.prescriptionId = "";
  vermedEditor.hidden = true;
  vermedEditStatus.textContent = "";
  vermedEditStatus.classList.remove("med-status-error");
}

function abrirEditorVermed(prescripcion) {
  vermedEditForm.dataset.prescriptionId = prescripcion.id;
  for (const field of [
    "diagnostico",
    "medicamento",
    "nombreComercial",
    "gramaje",
    "cantidad",
    "presentacion",
    "frecuencia",
    "duracion",
    "fechaInicio",
    "horaInicio"
  ]) {
    vermedEditForm.elements.namedItem(field).value = prescripcion[field] ?? "";
  }
  vermedEditStatus.textContent = "";
  vermedEditStatus.classList.remove("med-status-error");
  vermedEditor.hidden = false;
  vermedEditor.scrollIntoView({ behavior: "smooth", block: "start" });
}

vermedEditCancelButton?.addEventListener("click", cerrarEditorVermed);

vermedEditForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const user = auth.currentUser;
  const prescriptionId = vermedEditForm.dataset.prescriptionId;
  const prescripcion = vermedPrescripciones.find((item) => item.id === prescriptionId);
  if (!user || !prescripcion || prescripcion.ownerId !== user.uid) {
    vermedEditStatus.textContent = "No se encontró el tratamiento en la cuenta activa.";
    vermedEditStatus.classList.add("med-status-error");
    return;
  }

  const values = new FormData(vermedEditForm);
  const tratamiento = {
    diagnostico: String(values.get("diagnostico")).trim(),
    medicamento: String(values.get("medicamento")).trim(),
    nombreComercial: String(values.get("nombreComercial")).trim(),
    gramaje: String(values.get("gramaje")).trim(),
    cantidad: String(values.get("cantidad")).trim(),
    presentacion: String(values.get("presentacion")).trim(),
    frecuencia: Number(values.get("frecuencia")),
    duracion: Number(values.get("duracion")),
    fechaInicio: String(values.get("fechaInicio")),
    horaInicio: String(values.get("horaInicio"))
  };
  const nuevoHorario = calcularHorarioDosis(
    tratamiento.fechaInicio,
    tratamiento.horaInicio,
    tratamiento.frecuencia,
    tratamiento.duracion
  );
  if (!nuevoHorario.length) {
    vermedEditStatus.textContent = "Revisa la fecha, frecuencia, duración y hora de inicio.";
    vermedEditStatus.classList.add("med-status-error");
    return;
  }

  vermedEditSaveButton.disabled = true;
  vermedEditStatus.textContent = "Guardando cambios...";
  vermedEditStatus.classList.remove("med-status-error");
  try {
    const nuevosEstados = conservarEstadosDosis(
      prescripcion.horarioDosis,
      prescripcion.estadoDosis,
      nuevoHorario
    );
    await updateDoc(doc(db, "prescripciones", prescriptionId), {
      ...tratamiento,
      nombreMedicamento: tratamiento.medicamento,
      estadoDosis: nuevosEstados
    });

    Object.assign(prescripcion, tratamiento, {
      nombreMedicamento: tratamiento.medicamento,
      horarioDosis: nuevoHorario,
      estadoDosis: nuevosEstados
    });
    actualizarAccesoModulosDiabetes(
      vermedPrescripciones.some((item) => diagnosticoEsDiabetes(item.diagnostico))
    );
    cerrarEditorVermed();
    renderVermedLista();
    setVermedStatus("Tratamiento actualizado. Los estados de las dosis con el mismo día y hora se conservaron; las nuevas quedan pendientes.");
  } catch (error) {
    console.error("Error al actualizar el tratamiento:", error);
    vermedEditStatus.textContent = `No se pudo actualizar el tratamiento (${error.code ?? error.message}).`;
    vermedEditStatus.classList.add("med-status-error");
  } finally {
    vermedEditSaveButton.disabled = false;
  }
});

async function eliminarTratamientoVermed(prescripcion, button) {
  const user = auth.currentUser;
  if (!user || prescripcion.ownerId !== user.uid) {
    setVermedStatus("No tienes permiso para eliminar este tratamiento.", true);
    return;
  }
  if (!window.confirm("¿Eliminar el tratamiento completo y todos sus estados de dosis? Esta acción no se puede deshacer.")) {
    return;
  }

  button.disabled = true;
  try {
    await deleteDoc(doc(db, "prescripciones", prescripcion.id));
    vermedPrescripciones = vermedPrescripciones.filter((item) => item.id !== prescripcion.id);
    actualizarAccesoModulosDiabetes(
      vermedPrescripciones.some((item) => diagnosticoEsDiabetes(item.diagnostico))
    );
    if (vermedEditForm.dataset.prescriptionId === prescripcion.id) {
      cerrarEditorVermed();
    }
    renderVermedLista();
    setVermedStatus("Tratamiento eliminado.");
  } catch (error) {
    console.error("Error al eliminar el tratamiento:", error);
    if (error.code === "permission-denied") {
      setVermedStatus(
        "Firestore rechazó el borrado. Publica las reglas actualizadas de firestore.rules en el proyecto de esta aplicación.",
        true
      );
    } else {
      setVermedStatus(`No se pudo eliminar el tratamiento (${error.code ?? error.message}).`, true);
    }
  } finally {
    button.disabled = false;
  }
}

async function cargarPrescripcionesVermed(uid) {
  setVermedStatus("");
  vermedLista.innerHTML = '<p class="notice notice-muted">Cargando prescripciones...</p>';

  try {
    const prescriptionsQuery = query(
      collection(db, "prescripciones"),
      where("ownerId", "==", uid)
    );
    const snapshot = await getDocs(prescriptionsQuery);

    const docs = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }));

    vermedPrescripciones = docs.map((p) => {
      const fechaInicio = obtenerFechaInicioPrescripcion(p);
      const horarioDosis = calcularHorarioDosis(
        fechaInicio,
        p.horaInicio || "08:00",
        Number(p.frecuencia),
        Number(p.duracion)
      );
      const estados = Array.isArray(p.estadoDosis) ? p.estadoDosis : [];

      return {
        ...p,
        fechaInicio,
        horarioDosis,
        estadoDosis: horarioDosis.map((_, index) => estados[index] || "pendiente"),
        imagenBase64: p.imagenBase64 || null
      };
    });

    renderVermedLista();
  } catch (error) {
    console.error("Error al cargar prescripciones:", error);
    vermedLista.innerHTML = "";
    setVermedStatus(`Error al cargar prescripciones (${error.code ?? error.message}).`, true);
  }
}

async function actualizarEstadoDosisVermed(pIndex, indice, nuevoEstado) {
  const prescripcion = vermedPrescripciones[pIndex];
  if (!prescripcion || !prescripcion.id) {
    setVermedStatus("ID de prescripción no disponible.", true);
    return;
  }

  try {
    const estadosActuales = [...prescripcion.estadoDosis];
    estadosActuales[indice] = nuevoEstado;

    const docRef = doc(db, "prescripciones", prescripcion.id);
    await updateDoc(docRef, {
      estadoDosis: estadosActuales
    });

    prescripcion.estadoDosis = estadosActuales;
    renderVermedLista();
    const dosis = prescripcion.horarioDosis[indice];
    setVermedStatus(`Dosis del ${formatearFechaCorta(dosis.fecha)} a las ${dosis.hora} marcada como ${nuevoEstado}.`);
  } catch (error) {
    console.error("Error al actualizar estado de dosis:", error);
    setVermedStatus(`Error al actualizar estado de dosis (${error.code ?? error.message}).`, true);
  }
}

vermedRefreshButton?.addEventListener("click", async () => {
  const user = auth.currentUser;
  if (!user) return;
  await cargarPrescripcionesVermed(user.uid);
});

onAuthStateChanged(auth, async (user) => {
  if (stopWatchingHistory) {
    stopWatchingHistory();
    stopWatchingHistory = undefined;
  }

  if (pageName === "access") {
    if (user) {
      try {
        const habilitado = await usuarioTieneMedicamentoParaDiabetes(user.uid);
        if (auth.currentUser?.uid !== user.uid) return;
        window.location.replace(
          habilitado ? "./registro-glicemias.html" : "./registrar-medicamentos.html"
        );
      } catch (error) {
        console.error("No se pudo verificar el acceso a Registro e Historial:", error);
        authStatus.textContent = "No se pudo verificar si tienes un medicamento para diabetes. Intenta de nuevo.";
      }
    }
    return;
  }

  if (!privatePage) {
    console.error(`No se encontró el contenedor privado para la página "${pageName}".`);
    return;
  }

  if (!user) {
    initializedUserId = undefined;
    window.location.replace("./index.html");
    return;
  }

  let tieneMedicamentoDiabetes;
  try {
    tieneMedicamentoDiabetes = await usuarioTieneMedicamentoParaDiabetes(user.uid);
  } catch (error) {
    if (auth.currentUser?.uid !== user.uid) return;
    console.error("No se pudo verificar el acceso a Registro e Historial:", error);
    actualizarAccesoModulosDiabetes(false);
    privatePage.hidden = false;
    if (pageStatus) {
      pageStatus.textContent = "No se pudo verificar tu acceso a Registro e Historial. Intenta recargar la página.";
    }
    const moduloRestringido = pageName === "glucemias"
      ? glucoseInput?.closest(".card")
      : pageName === "historial"
        ? historyBody?.closest(".card")
        : null;
    if (moduloRestringido) {
      moduloRestringido.hidden = true;
    }
    return;
  }
  if (auth.currentUser?.uid !== user.uid) return;

  actualizarAccesoModulosDiabetes(tieneMedicamentoDiabetes);
  if (!tieneMedicamentoDiabetes && ["glucemias", "historial"].includes(pageName)) {
    window.location.replace("./registrar-medicamentos.html");
    return;
  }

  if (initializedUserId === user.uid) {
    return;
  }

  initializedUserId = user.uid;
  privatePage.hidden = false;

  if (pageName === "glucemias") {
    setDeviceDateTime();
    cargarTablaDosis().catch((error) => {
      formStatus.textContent =
        `No se pudo cargar la tabla de dosis (${error.code ?? error.message}).`;
    });
  } else if (pageName === "historial") {
    watchHistory(user);
  } else if (pageName === "horarios") {
    loadAlertSettings(user).catch((error) => {
      alertStatus.textContent =
        `No se pudieron cargar los horarios (${error.code ?? error.message}).`;
    });
  } else if (pageName === "registrar-medicamentos") {
    cargarCatalogosMedicamentos().catch((error) => {
      setMedStatus(`No se pudieron cargar los catálogos (${error.message}).`, true);
    });
  } else if (pageName === "ver-medicamentos") {
    cargarNombreUsuarioVermed(user);
    cargarPrescripcionesVermed(user.uid);
  } else {
    console.error(`Página privada desconocida: "${pageName}".`);
  }
});

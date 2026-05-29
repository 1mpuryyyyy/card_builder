
const BUILD_COLS = 12;
const BUILD_ROWS = 8;
const BOARD_COLS = 4;
const MIN_BOARD_ROWS = 3;
const BOARD_DRAG_THRESHOLD = 6;
const CARD_DRAG_TYPE = "application/x-card-builder";
const LS_CARDS = "cat-card-builder.cards.v1";
const LS_BOARD = "cat-card-builder.board.v1";

const state = {
  activeView: "builder",
  board: [],
  boardDragging: null,
  boardPointerDrag: null,
  cards: [],
  currentImageUrl: "",
  currentPhotoProvider: "",
  draggingText: null,
  editingCardId: null,
  selectedBlockId: null,
  textBlocks: [],
  toastTimer: null
};

const dom = {};

document.addEventListener("DOMContentLoaded", init);

function init() {
  bindDom();
  state.cards = loadArray(LS_CARDS);
  state.board = loadArray(LS_BOARD).filter((id) => findCard(id));
  renderBuilderLabels();
  renderBoardLabels(MIN_BOARD_ROWS);
  bindEvents();
  startNewCard();
  renderLibrary();
  renderBoard();
  setActiveView("builder");
}

function bindDom() {
  dom.tabButtons = Array.from(document.querySelectorAll(".tab-button"));
  dom.builderScreen = document.getElementById("builderScreen");
  dom.galleryScreen = document.getElementById("galleryScreen");
  dom.builderColumnLabels = document.getElementById("builderColumnLabels");
  dom.builderRowLabels = document.getElementById("builderRowLabels");
  dom.boardColumnLabels = document.getElementById("boardColumnLabels");
  dom.boardRowLabels = document.getElementById("boardRowLabels");
  dom.imageStage = document.getElementById("imageStage");
  dom.stageEmpty = document.getElementById("stageEmpty");
  dom.textLayer = document.getElementById("textLayer");
  dom.photoStatus = document.getElementById("photoStatus");
  dom.saveCardButton = document.getElementById("saveCardButton");
  dom.newCardButton = document.getElementById("newCardButton");
  dom.changePhotoButton = document.getElementById("changePhotoButton");
  dom.addTextButton = document.getElementById("addTextButton");
  dom.textValue = document.getElementById("textValue");
  dom.rangeValue = document.getElementById("rangeValue");
  dom.fontSizeValue = document.getElementById("fontSizeValue");
  dom.colorValue = document.getElementById("colorValue");
  dom.backgroundValue = document.getElementById("backgroundValue");
  dom.alignValue = document.getElementById("alignValue");
  dom.deleteTextButton = document.getElementById("deleteTextButton");
  dom.libraryList = document.getElementById("libraryList");
  dom.libraryCount = document.getElementById("libraryCount");
  dom.boardGrid = document.getElementById("boardGrid");
  dom.boardCount = document.getElementById("boardCount");
  dom.clearBoardButton = document.getElementById("clearBoardButton");
  dom.toast = document.getElementById("toast");
}

function bindEvents() {
  dom.tabButtons.forEach((button) => {
    button.addEventListener("click", () => setActiveView(button.dataset.view));
  });

  dom.newCardButton.addEventListener("click", startNewCard);
  dom.changePhotoButton.addEventListener("click", loadRandomPhoto);
  dom.addTextButton.addEventListener("click", () => {
    const block = createTextBlock();
    selectBlock(block.id);
    renderTextBlocks();
    syncInspector();
  });
  dom.saveCardButton.addEventListener("click", saveCurrentCard);
  dom.deleteTextButton.addEventListener("click", deleteSelectedBlock);

  dom.textLayer.addEventListener("pointerdown", onTextPointerDown);
  dom.imageStage.addEventListener("pointerdown", (event) => {
    if (event.target === dom.imageStage || event.target === dom.textLayer) {
      selectBlock(null);
    }
  });
  document.addEventListener("pointermove", onTextPointerMove);
  document.addEventListener("pointerup", endTextDrag);
  document.addEventListener("pointercancel", endTextDrag);

  dom.textValue.addEventListener("input", () => updateSelectedBlock({ text: dom.textValue.value }));
  dom.fontSizeValue.addEventListener("input", () => {
    updateSelectedBlock({ fontSize: Number(dom.fontSizeValue.value) });
  });
  dom.colorValue.addEventListener("input", () => updateSelectedBlock({ color: dom.colorValue.value }));
  dom.backgroundValue.addEventListener("change", () => {
    updateSelectedBlock({ background: dom.backgroundValue.value });
  });
  dom.alignValue.addEventListener("change", () => updateSelectedBlock({ align: dom.alignValue.value }));
  dom.rangeValue.addEventListener("input", applyRangeInput);
  dom.rangeValue.addEventListener("blur", () => {
    const block = selectedBlock();
    if (block) {
      dom.rangeValue.value = formatRange(block);
      dom.rangeValue.classList.remove("input-error");
    }
  });

  dom.libraryList.addEventListener("click", onLibraryClick);
  dom.libraryList.addEventListener("dragstart", onLibraryDragStart);
  dom.libraryList.addEventListener("dragend", endBoardDrag);
  dom.boardGrid.addEventListener("dragstart", onBoardDragStart);
  dom.boardGrid.addEventListener("dragover", onBoardDragOver);
  dom.boardGrid.addEventListener("dragleave", onBoardDragLeave);
  dom.boardGrid.addEventListener("drop", onBoardDrop);
  dom.boardGrid.addEventListener("dragend", endBoardDrag);
  dom.boardGrid.addEventListener("pointerdown", onBoardPointerDown);
  dom.boardGrid.addEventListener("click", onBoardClick);
  document.addEventListener("pointermove", onBoardPointerMove);
  document.addEventListener("pointerup", onBoardPointerUp);
  document.addEventListener("pointercancel", cancelBoardPointerDrag);
  dom.clearBoardButton.addEventListener("click", clearBoard);
}

function startNewCard() {
  state.editingCardId = null;
  state.currentImageUrl = "";
  state.currentPhotoProvider = "";
  state.textBlocks = [];
  state.selectedBlockId = null;
  createTextBlock({
    align: "center",
    background: "rgba(0, 0, 0, 0.42)",
    color: "#ffffff",
    fontSize: 34,
    range: "B2:E3",
    text: "Ваш текст"
  });
  dom.saveCardButton.textContent = "Сохранить";
  renderTextBlocks();
  syncInspector();
  updateStageImage();
  loadRandomPhoto();
}

async function loadRandomPhoto() {
  dom.changePhotoButton.disabled = true;
  dom.photoStatus.textContent = "Фото загружается";

  try {
    const response = await fetch("/api/photos/random", {
      headers: { accept: "application/json" }
    });

    if (!response.ok) {
      throw new Error("Photo API request failed");
    }

    const photo = await response.json();
    state.currentImageUrl = photo.url;
    state.currentPhotoProvider = photo.provider || "Фото";
  } catch {
    const seed = encodeURIComponent(`${Date.now()}-${Math.random().toString(16).slice(2)}`);
    state.currentImageUrl = `https://cataas.com/cat?width=1200&height=900&fit=cover&seed=${seed}`;
    state.currentPhotoProvider = "Cataas fallback";
  } finally {
    dom.photoStatus.textContent = state.currentPhotoProvider;
    updateStageImage();
    dom.changePhotoButton.disabled = false;
  }
}

function setActiveView(view) {
  state.activeView = view === "board" ? "board" : "builder";
  dom.builderScreen.classList.toggle("active", state.activeView === "builder");
  dom.galleryScreen.classList.toggle("active", state.activeView === "board");
  dom.tabButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.view === state.activeView);
  });

  if (state.activeView === "board") {
    renderLibrary();
    renderBoard();
  }
}

function renderBuilderLabels() {
  dom.builderColumnLabels.style.setProperty("--cols", BUILD_COLS);
  dom.builderRowLabels.style.setProperty("--rows", BUILD_ROWS);
  dom.builderColumnLabels.innerHTML = "";
  dom.builderRowLabels.innerHTML = "";

  getLetters(BUILD_COLS).forEach((letter) => {
    dom.builderColumnLabels.appendChild(labelSpan(letter));
  });
  Array.from({ length: BUILD_ROWS }, (_, index) => index + 1).forEach((row) => {
    dom.builderRowLabels.appendChild(labelSpan(row));
  });
}

function renderBoardLabels(rows) {
  dom.boardColumnLabels.style.setProperty("--cols", BOARD_COLS);
  dom.boardRowLabels.style.setProperty("--rows", rows);
  dom.boardColumnLabels.innerHTML = "";
  dom.boardRowLabels.innerHTML = "";

  getLetters(BOARD_COLS).forEach((letter) => {
    dom.boardColumnLabels.appendChild(labelSpan(letter));
  });
  Array.from({ length: rows }, (_, index) => index + 1).forEach((row) => {
    dom.boardRowLabels.appendChild(labelSpan(row));
  });
}

function labelSpan(value) {
  const span = document.createElement("span");
  span.textContent = value;
  return span;
}

function updateStageImage() {
  if (state.currentImageUrl) {
    dom.imageStage.style.backgroundImage = cssUrl(state.currentImageUrl);
    dom.stageEmpty.hidden = true;
  } else {
    dom.imageStage.style.backgroundImage = "";
    dom.stageEmpty.hidden = false;
  }
}

function createTextBlock(options = {}) {
  const range = parseRange(options.range || nextTextRange());
  const block = {
    id: makeId("text"),
    align: options.align || "center",
    background: options.background || "rgba(0, 0, 0, 0.42)",
    color: options.color || "#ffffff",
    endCol: range.endCol,
    endRow: range.endRow,
    fontSize: options.fontSize || 32,
    startCol: range.startCol,
    startRow: range.startRow,
    text: options.text || "Новый текст"
  };
  state.textBlocks.push(block);
  return block;
}

function nextTextRange() {
  const row = Math.min(BUILD_ROWS - 2, 1 + (state.textBlocks.length % 4));
  const col = Math.min(BUILD_COLS - 4, 1 + (state.textBlocks.length % 3));
  return `${columnName(col)}${row + 1}:${columnName(col + 3)}${row + 2}`;
}

function renderTextBlocks() {
  dom.textLayer.innerHTML = "";

  state.textBlocks.forEach((block) => {
    const element = document.createElement("div");
    element.className = "text-block";
    element.dataset.id = block.id;
    element.classList.toggle("selected", block.id === state.selectedBlockId);
    applyGridPosition(element, block);
    applyTextStyle(element, block);

    const copy = document.createElement("span");
    copy.className = "copy";
    copy.textContent = block.text || "";

    const handle = document.createElement("span");
    handle.className = "resize-handle";
    handle.title = "Размер блока";

    element.append(copy, handle);
    dom.textLayer.appendChild(element);
  });
}

function applyGridPosition(element, block) {
  const left = (block.startCol / BUILD_COLS) * 100;
  const top = (block.startRow / BUILD_ROWS) * 100;
  const width = ((block.endCol - block.startCol + 1) / BUILD_COLS) * 100;
  const height = ((block.endRow - block.startRow + 1) / BUILD_ROWS) * 100;
  element.style.left = `${left}%`;
  element.style.top = `${top}%`;
  element.style.width = `${width}%`;
  element.style.height = `${height}%`;
}

function applyTextStyle(element, block, scale = 1) {
  element.style.background = block.background;
  element.style.color = block.color;
  element.style.fontSize = `${Math.max(8, Math.round(block.fontSize * scale))}px`;
  element.style.textAlign = block.align;
  element.style.justifyContent = justifyValue(block.align);
}

function onTextPointerDown(event) {
  const blockElement = event.target.closest(".text-block");
  if (!blockElement) {
    return;
  }

  const block = state.textBlocks.find((item) => item.id === blockElement.dataset.id);
  if (!block) {
    return;
  }

  selectBlock(block.id);

  const rect = dom.imageStage.getBoundingClientRect();
  state.draggingText = {
    base: { ...block },
    cellHeight: rect.height / BUILD_ROWS,
    cellWidth: rect.width / BUILD_COLS,
    id: block.id,
    mode: event.target.closest(".resize-handle") ? "resize" : "move",
    startX: event.clientX,
    startY: event.clientY
  };

  event.preventDefault();
}

function onTextPointerMove(event) {
  const drag = state.draggingText;
  if (!drag) {
    return;
  }

  const block = state.textBlocks.find((item) => item.id === drag.id);
  if (!block) {
    return;
  }

  const deltaCol = Math.round((event.clientX - drag.startX) / drag.cellWidth);
  const deltaRow = Math.round((event.clientY - drag.startY) / drag.cellHeight);

  if (drag.mode === "move") {
    const width = drag.base.endCol - drag.base.startCol;
    const height = drag.base.endRow - drag.base.startRow;
    const startCol = clamp(drag.base.startCol + deltaCol, 0, BUILD_COLS - width - 1);
    const startRow = clamp(drag.base.startRow + deltaRow, 0, BUILD_ROWS - height - 1);
    block.startCol = startCol;
    block.startRow = startRow;
    block.endCol = startCol + width;
    block.endRow = startRow + height;
  } else {
    block.endCol = clamp(drag.base.endCol + deltaCol, block.startCol, BUILD_COLS - 1);
    block.endRow = clamp(drag.base.endRow + deltaRow, block.startRow, BUILD_ROWS - 1);
  }

  renderTextBlocks();
  syncInspector();
}

function endTextDrag() {
  state.draggingText = null;
}

function selectBlock(id) {
  state.selectedBlockId = id;
  renderTextBlocks();
  syncInspector();
}

function selectedBlock() {
  return state.textBlocks.find((block) => block.id === state.selectedBlockId) || null;
}

function syncInspector() {
  const block = selectedBlock();
  const disabled = !block;
  [dom.textValue, dom.rangeValue, dom.fontSizeValue, dom.colorValue, dom.backgroundValue, dom.alignValue, dom.deleteTextButton]
    .forEach((element) => {
      element.disabled = disabled;
    });

  if (!block) {
    dom.textValue.value = "";
    dom.rangeValue.value = "";
    dom.rangeValue.classList.remove("input-error");
    return;
  }

  dom.textValue.value = block.text;
  dom.rangeValue.value = formatRange(block);
  dom.fontSizeValue.value = block.fontSize;
  dom.colorValue.value = block.color;
  dom.backgroundValue.value = block.background;
  dom.alignValue.value = block.align;
  dom.rangeValue.classList.remove("input-error");
}

function updateSelectedBlock(patch) {
  const block = selectedBlock();
  if (!block) {
    return;
  }

  Object.assign(block, patch);
  renderTextBlocks();
}

function applyRangeInput() {
  const parsed = tryParseRange(dom.rangeValue.value);
  if (!parsed) {
    dom.rangeValue.classList.add("input-error");
    return;
  }

  dom.rangeValue.classList.remove("input-error");
  updateSelectedBlock(parsed);
}

function deleteSelectedBlock() {
  const block = selectedBlock();
  if (!block) {
    return;
  }

  state.textBlocks = state.textBlocks.filter((item) => item.id !== block.id);
  state.selectedBlockId = state.textBlocks[0] ? state.textBlocks[0].id : null;
  renderTextBlocks();
  syncInspector();
}

function saveCurrentCard() {
  if (!state.currentImageUrl) {
    showToast("Фото еще загружается");
    return;
  }

  const now = new Date().toISOString();
  const payload = {
    id: state.editingCardId || makeId("card"),
    blocks: copyBlocks(state.textBlocks),
    createdAt: now,
    imageUrl: state.currentImageUrl,
    photoProvider: state.currentPhotoProvider,
    title: getCardTitle(state.textBlocks)
  };

  if (state.editingCardId) {
    state.cards = state.cards.map((card) => (card.id === state.editingCardId ? payload : card));
  } else {
    state.cards.unshift(payload);
  }

  saveArray(LS_CARDS, state.cards);
  renderLibrary();
  showToast("Карточка сохранена");
  setActiveView("board");
}

function loadCardIntoBuilder(cardId) {
  const card = findCard(cardId);
  if (!card) {
    return;
  }

  state.editingCardId = card.id;
  state.currentImageUrl = card.imageUrl;
  state.currentPhotoProvider = card.photoProvider || "";
  state.textBlocks = copyBlocks(card.blocks).map((block) => ({ ...block, id: block.id || makeId("text") }));
  state.selectedBlockId = state.textBlocks[0] ? state.textBlocks[0].id : null;
  dom.saveCardButton.textContent = "Обновить";
  dom.photoStatus.textContent = state.currentPhotoProvider || "Сохраненное фото";
  updateStageImage();
  renderTextBlocks();
  syncInspector();
  setActiveView("builder");
}

function renderLibrary() {
  dom.libraryCount.textContent = state.cards.length;
  dom.libraryList.innerHTML = "";

  if (!state.cards.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "Библиотека пуста";
    dom.libraryList.appendChild(empty);
    return;
  }

  state.cards.forEach((card) => {
    const item = document.createElement("article");
    item.className = "library-item";
    item.dataset.cardId = card.id;
    item.draggable = true;

    const preview = createCardPreview(card, 0.34);
    const copy = document.createElement("div");
    copy.className = "library-copy";

    const title = document.createElement("div");
    title.className = "library-title";
    title.textContent = card.title;

    const date = document.createElement("div");
    date.className = "library-date";
    date.textContent = formatDate(card.createdAt);

    const actions = document.createElement("div");
    actions.className = "library-actions";
    actions.append(
      actionButton("В сетку", "add"),
      actionButton("Открыть", "edit"),
      actionButton("Удалить", "delete")
    );

    copy.append(title, date, actions);
    item.append(preview, copy);
    dom.libraryList.appendChild(item);
  });
}

function actionButton(text, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.action = action;
  button.textContent = text;
  return button;
}

function onLibraryClick(event) {
  const button = event.target.closest("button[data-action]");
  const item = event.target.closest(".library-item");
  if (!button || !item) {
    return;
  }

  const cardId = item.dataset.cardId;
  if (button.dataset.action === "add") {
    moveOrAddBoardCard(cardId, state.board.length);
    showToast("Карточка добавлена в сетку");
    return;
  }

  if (button.dataset.action === "edit") {
    loadCardIntoBuilder(cardId);
    return;
  }

  if (button.dataset.action === "delete") {
    deleteCard(cardId);
  }
}

function onLibraryDragStart(event) {
  const item = event.target.closest(".library-item");
  if (!item) {
    return;
  }
  setDragPayload(event, { cardId: item.dataset.cardId, source: "library" });
}

function deleteCard(cardId) {
  const card = findCard(cardId);
  if (!card) {
    return;
  }

  const ok = window.confirm(`Удалить "${card.title}"?`);
  if (!ok) {
    return;
  }

  state.cards = state.cards.filter((item) => item.id !== cardId);
  state.board = state.board.filter((id) => id !== cardId);
  saveArray(LS_CARDS, state.cards);
  saveArray(LS_BOARD, state.board);
  renderLibrary();
  renderBoard();
  showToast("Карточка удалена");
}

function renderBoard() {
  state.board = state.board.filter((id) => findCard(id));
  const rows = Math.max(MIN_BOARD_ROWS, Math.ceil((state.board.length + 1) / BOARD_COLS));
  renderBoardLabels(rows);
  dom.boardGrid.style.setProperty("--cols", BOARD_COLS);
  dom.boardGrid.innerHTML = "";
  dom.boardCount.textContent = `${state.board.length} ${pluralizeCard(state.board.length)}`;

  const totalSlots = rows * BOARD_COLS;
  for (let index = 0; index < totalSlots; index += 1) {
    const slot = document.createElement("div");
    slot.className = "board-slot";
    slot.dataset.index = index;
    slot.dataset.cell = indexToCell(index);

    const card = findCard(state.board[index]);
    if (card) {
      slot.appendChild(createBoardCard(card, index));
    }

    dom.boardGrid.appendChild(slot);
  }
}

function createBoardCard(card, index) {
  const item = document.createElement("article");
  item.className = "board-card";
  item.dataset.cardId = card.id;
  item.dataset.index = index;
  item.draggable = false;

  const preview = createCardPreview(card, 0.48);
  const footer = document.createElement("div");
  footer.className = "board-card-footer";

  const cell = document.createElement("strong");
  cell.textContent = indexToCell(index);

  const title = document.createElement("span");
  title.textContent = card.title;

  const remove = document.createElement("button");
  remove.type = "button";
  remove.dataset.action = "remove-board";
  remove.textContent = "x";
  remove.title = "Убрать из сетки";

  footer.append(cell, title, remove);
  item.append(preview, footer);
  return item;
}

function createCardPreview(card, scale) {
  const preview = document.createElement("div");
  preview.className = "card-preview";
  preview.style.backgroundImage = cssUrl(card.imageUrl);

  (card.blocks || []).forEach((block) => {
    const text = document.createElement("div");
    text.className = "preview-text";
    text.textContent = block.text || "";
    applyGridPosition(text, block);
    applyTextStyle(text, block, scale);
    preview.appendChild(text);
  });

  return preview;
}

function onBoardDragStart(event) {
  const card = event.target.closest(".board-card");
  if (!card) {
    return;
  }

  setDragPayload(event, {
    cardId: card.dataset.cardId,
    index: Number(card.dataset.index),
    source: "board"
  });
}

function onBoardDragOver(event) {
  if (!hasBoardDragData(event)) {
    return;
  }

  event.preventDefault();
  event.dataTransfer.dropEffect = state.boardDragging && state.boardDragging.source === "library" ? "copy" : "move";

  const slot = event.target.closest(".board-slot");
  if (!slot) {
    return;
  }

  clearBoardHighlights();
  slot.classList.add("drop-target");
}

function onBoardDragLeave(event) {
  if (!dom.boardGrid.contains(event.relatedTarget)) {
    clearBoardHighlights();
  }
}

function onBoardDrop(event) {
  const payload = state.boardDragging || readDragPayload(event);
  const slot = event.target.closest(".board-slot");
  if (!payload || !payload.cardId || !slot) {
    return;
  }

  event.preventDefault();
  clearBoardHighlights();
  moveOrAddBoardCard(payload.cardId, Number(slot.dataset.index));
  endBoardDrag();
}

function onBoardClick(event) {
  const removeButton = event.target.closest("button[data-action='remove-board']");
  if (!removeButton) {
    return;
  }

  const card = event.target.closest(".board-card");
  if (!card) {
    return;
  }

  state.board = state.board.filter((id) => id !== card.dataset.cardId);
  saveArray(LS_BOARD, state.board);
  renderBoard();
}

function onBoardPointerDown(event) {
  if (event.button !== undefined && event.button !== 0) {
    return;
  }

  if (event.target.closest("button")) {
    return;
  }

  const card = event.target.closest(".board-card");
  if (!card) {
    return;
  }

  state.boardPointerDrag = {
    cardId: card.dataset.cardId,
    element: card,
    moved: false,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    targetIndex: Number(card.dataset.index)
  };

  if (card.setPointerCapture) {
    card.setPointerCapture(event.pointerId);
  }
}

function onBoardPointerMove(event) {
  const drag = state.boardPointerDrag;
  if (!drag || drag.pointerId !== event.pointerId) {
    return;
  }

  const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
  if (!drag.moved && distance < BOARD_DRAG_THRESHOLD) {
    return;
  }

  drag.moved = true;
  drag.element.classList.add("dragging");

  const slot = boardSlotFromPoint(event.clientX, event.clientY);
  clearBoardHighlights();

  if (slot) {
    drag.targetIndex = Number(slot.dataset.index);
    slot.classList.add("drop-target");
  }

  event.preventDefault();
}

function onBoardPointerUp(event) {
  const drag = state.boardPointerDrag;
  if (!drag || drag.pointerId !== event.pointerId) {
    return;
  }

  const shouldMove = drag.moved && Number.isInteger(drag.targetIndex);
  const { cardId, targetIndex } = drag;
  cancelBoardPointerDrag(event);

  if (shouldMove) {
    moveOrAddBoardCard(cardId, targetIndex);
  }
}

function cancelBoardPointerDrag(event) {
  const drag = state.boardPointerDrag;
  if (!drag || (event && drag.pointerId !== event.pointerId)) {
    return;
  }

  if (drag.element.releasePointerCapture) {
    try {
      drag.element.releasePointerCapture(drag.pointerId);
    } catch {
      // The pointer can already be released by the browser.
    }
  }

  drag.element.classList.remove("dragging");
  state.boardPointerDrag = null;
  clearBoardHighlights();
}

function boardSlotFromPoint(x, y) {
  const element = document.elementFromPoint(x, y);
  const slot = element && element.closest(".board-slot");
  return slot && dom.boardGrid.contains(slot) ? slot : null;
}

function moveOrAddBoardCard(cardId, targetIndex) {
  if (!findCard(cardId)) {
    return;
  }

  const withoutCard = state.board.filter((id) => id !== cardId);
  const insertIndex = Math.min(targetIndex, withoutCard.length);

  withoutCard.splice(insertIndex, 0, cardId);
  state.board = withoutCard;
  saveArray(LS_BOARD, state.board);
  renderBoard();
}

function clearBoard() {
  if (!state.board.length) {
    return;
  }

  const ok = window.confirm("Очистить сетку?");
  if (!ok) {
    return;
  }

  state.board = [];
  saveArray(LS_BOARD, state.board);
  renderBoard();
  showToast("Сетка очищена");
}

function clearBoardHighlights() {
  dom.boardGrid.querySelectorAll(".drop-target").forEach((slot) => {
    slot.classList.remove("drop-target");
  });
}

function endBoardDrag() {
  state.boardDragging = null;
  clearBoardHighlights();
}

function setDragPayload(event, payload) {
  const serialized = JSON.stringify(payload);
  state.boardDragging = payload;
  event.dataTransfer.effectAllowed = "copyMove";
  event.dataTransfer.setData(CARD_DRAG_TYPE, serialized);
  event.dataTransfer.setData("application/json", serialized);
  event.dataTransfer.setData("text/plain", serialized);
}

function readDragPayload(event) {
  const raw = event.dataTransfer.getData(CARD_DRAG_TYPE)
    || event.dataTransfer.getData("application/json")
    || event.dataTransfer.getData("text/plain");
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function hasBoardDragData(event) {
  if (state.boardDragging) {
    return true;
  }

  return Array.from(event.dataTransfer.types || []).includes(CARD_DRAG_TYPE);
}

function parseRange(value) {
  const parsed = tryParseRange(value);
  if (!parsed) {
    return {
      endCol: 3,
      endRow: 1,
      startCol: 0,
      startRow: 0
    };
  }
  return parsed;
}

function tryParseRange(value) {
  const clean = String(value || "").trim().replace(/\s+/g, "").toUpperCase();
  if (!clean) {
    return null;
  }

  const [first, second = first] = clean.split(":");
  const start = parseCell(first);
  const end = parseCell(second);
  if (!start || !end) {
    return null;
  }

  return {
    endCol: Math.max(start.col, end.col),
    endRow: Math.max(start.row, end.row),
    startCol: Math.min(start.col, end.col),
    startRow: Math.min(start.row, end.row)
  };
}

function parseCell(value) {
  const match = /^([A-Z]+)([1-9][0-9]*)$/.exec(value);
  if (!match) {
    return null;
  }

  const col = columnIndex(match[1]);
  const row = Number(match[2]) - 1;
  if (col < 0 || col >= BUILD_COLS || row < 0 || row >= BUILD_ROWS) {
    return null;
  }

  return { col, row };
}

function formatRange(block) {
  const start = `${columnName(block.startCol)}${block.startRow + 1}`;
  const end = `${columnName(block.endCol)}${block.endRow + 1}`;
  return start === end ? start : `${start}:${end}`;
}

function columnIndex(letters) {
  let total = 0;
  for (const letter of letters) {
    total = total * 26 + (letter.charCodeAt(0) - 64);
  }
  return total - 1;
}

function columnName(index) {
  let value = index + 1;
  let name = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

function getLetters(count) {
  return Array.from({ length: count }, (_, index) => columnName(index));
}

function indexToCell(index) {
  const col = index % BOARD_COLS;
  const row = Math.floor(index / BOARD_COLS) + 1;
  return `${columnName(col)}${row}`;
}

function findCard(cardId) {
  return state.cards.find((card) => card.id === cardId) || null;
}

function copyBlocks(blocks) {
  return (blocks || []).map((block) => ({ ...block }));
}

function getCardTitle(blocks) {
  const text = (blocks || [])
    .map((block) => block.text)
    .find((value) => value && value.trim());
  if (!text) {
    return `Карточка ${state.cards.length + 1}`;
  }

  const clean = text.trim().replace(/\s+/g, " ");
  return clean.length > 34 ? `${clean.slice(0, 31)}...` : clean;
}

function formatDate(value) {
  const date = value ? new Date(value) : new Date();
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "2-digit"
  }).format(date);
}

function pluralizeCard(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return "карточка";
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return "карточки";
  }
  return "карточек";
}

function justifyValue(align) {
  if (align === "left") {
    return "flex-start";
  }
  if (align === "right") {
    return "flex-end";
  }
  return "center";
}

function cssUrl(url) {
  return url ? `url("${String(url).replace(/"/g, "%22")}")` : "";
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function makeId(prefix) {
  if (window.crypto && window.crypto.randomUUID) {
    return `${prefix}-${window.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadArray(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveArray(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function showToast(message) {
  window.clearTimeout(state.toastTimer);
  dom.toast.textContent = message;
  dom.toast.hidden = false;
  state.toastTimer = window.setTimeout(() => {
    dom.toast.hidden = true;
  }, 2200);
}

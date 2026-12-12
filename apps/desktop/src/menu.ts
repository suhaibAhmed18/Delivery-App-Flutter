import { app, Menu, type MenuItemConstructorOptions } from "electron";

export interface MenuActions {
  reload(): void;
  openTerms(): void;
  openPrivacy(): void;
}

/** Edit, View, Window and Help, plus the app menu on macOS. */
export function buildAppMenu(actions: MenuActions): Menu {
  const mac = process.platform === "darwin";
  const template: MenuItemConstructorOptions[] = [
    ...(mac ? [{ role: "appMenu" } as const] : []),
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { label: "Reload", accelerator: "CmdOrCtrl+R", click: () => { actions.reload(); } },
        { label: "Reload", accelerator: "F5", click: () => { actions.reload(); }, visible: false, acceleratorWorksWhenHidden: true },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        // Ctrl+= zooms in too, as in browsers, without the Shift that Ctrl++ needs.
        { role: "zoomIn", accelerator: "CmdOrCtrl+=", visible: false, acceleratorWorksWhenHidden: true },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
        ...(app.isPackaged ? [] : [{ type: "separator" } as const, { role: "toggleDevTools" } as const]),
      ],
    },
    { role: "windowMenu" },
    {
      role: "help",
      submenu: [
        { label: "Terms of Service", click: () => { actions.openTerms(); } },
        { label: "Privacy Policy", click: () => { actions.openPrivacy(); } },
        ...(mac ? [] : [{ type: "separator" } as const, { role: "about" } as const]),
      ],
    },
  ];
  return Menu.buildFromTemplate(template);
}

/** Cut, copy and paste on right-click, with spelling suggestions in text fields. */
export function editContextMenu(params: Electron.ContextMenuParams, replaceMisspelling: (word: string) => void): Menu | null {
  const items: MenuItemConstructorOptions[] = params.dictionarySuggestions
    .slice(0, 5)
    .map((word) => ({ label: word, click: () => { replaceMisspelling(word); } }));
  if (items.length > 0) items.push({ type: "separator" });

  const { editFlags, isEditable, selectionText } = params;
  if (isEditable) {
    items.push(
      { role: "cut", enabled: editFlags.canCut },
      { role: "copy", enabled: editFlags.canCopy },
      { role: "paste", enabled: editFlags.canPaste },
      { type: "separator" },
      { role: "selectAll", enabled: editFlags.canSelectAll },
    );
  } else if (selectionText.trim() !== "") {
    items.push({ role: "copy", enabled: editFlags.canCopy });
  }
  return items.length > 0 ? Menu.buildFromTemplate(items) : null;
}

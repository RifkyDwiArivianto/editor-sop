"use client";

import { cx } from "@/lib/files";
import DraftsPopover from "./popovers/DraftsPopover";
import FilesPopover from "./popovers/FilesPopover";
import LockVersionDialog from "./popovers/LockVersionDialog";
import SettingsDialog from "./popovers/SettingsDialog";
import ShareDialog from "./popovers/ShareDialog";
import type { ActiveOverlay, PopoversProps } from "./popovers/types";

export type { ActiveOverlay };

export default function EditorPopovers(props: PopoversProps) {
  const { overlay, onClose } = props;
  if (!overlay) return null;

  const isTransparent = overlay === "drafts";

  return (
    <>
      <button
        type="button"
        className={cx("pop-scrim", isTransparent && "transparent")}
        onClick={onClose}
        aria-label="Tutup dialog"
      />
      {overlay === "files" && <FilesPopover {...props} />}
      {overlay === "drafts" && <DraftsPopover {...props} />}
      {overlay === "lockVersion" && <LockVersionDialog {...props} />}
      {overlay === "share" && <ShareDialog {...props} />}
      {overlay === "settings" && <SettingsDialog {...props} />}
    </>
  );
}

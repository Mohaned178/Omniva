'use client';

import { X } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useId, useState, type DragEvent } from 'react';
import { useFileSizeText } from '@/components/files/use-file-size-text';
import { fileTag } from '@/components/ui/file-tile';
import { cn } from '@/lib/utils';

interface FileDropProps {
  /** The files chosen so far; they are attached when the record is saved. */
  readonly files: readonly File[];
  readonly onAdd: (added: readonly File[]) => void;
  readonly onRemove: (file: File) => void;
  readonly isDisabled?: boolean;
}

/**
 * A place to drop files, or choose them, for the record being made (Figma "File drop"). A real
 * file input sits under it, so keyboard and screen reader users choose files the usual way. The
 * files stay on the device until Save, so a form left unsaved leaves nothing uploaded behind.
 */
export function FileDrop({ files, onAdd, onRemove, isDisabled = false }: FileDropProps) {
  const t = useTranslations('records.form.drop');
  const sizeText = useFileSizeText();
  const id = useId();
  const [isDragging, setIsDragging] = useState(false);

  function drop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setIsDragging(false);
    if (!isDisabled) onAdd([...event.dataTransfer.files]);
  }

  return (
    <div className="grid gap-3">
      <div
        data-slot="file-drop"
        data-dragging={isDragging ? '' : undefined}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => {
          setIsDragging(false);
        }}
        onDrop={drop}
        className={cn(
          'bg-paper-raised border-border focus-within:outline-outline relative grid min-h-[93px] content-center justify-items-center gap-1 rounded-2xl border-2 border-dashed px-6 py-5 text-center focus-within:outline-2 focus-within:outline-offset-2',
          isDragging && 'bg-primary-tint border-outline',
        )}
      >
        <input
          id={id}
          type="file"
          multiple
          disabled={isDisabled}
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            onAdd([...(event.target.files ?? [])]);
            // So choosing the same file again still counts as a change.
            event.target.value = '';
          }}
          className="peer sr-only"
        />
        <label
          htmlFor={id}
          className="text-label cursor-pointer after:absolute after:inset-0 after:content-['']"
        >
          {t('label')}
        </label>
        <p id={`${id}-hint`} className="text-secondary text-muted-foreground">
          {t('hint')}
        </p>
      </div>
      {files.length === 0 ? null : (
        <ul aria-label={t('listLabel')} className="grid gap-2">
          {files.map((file) => (
            <li
              key={`${file.name}-${file.size.toString()}-${file.lastModified.toString()}`}
              className="bg-paper-raised border-border flex items-center gap-3 rounded-md border-2 px-3 py-2.5"
            >
              <span
                aria-hidden="true"
                className="border-outline bg-muted text-muted-foreground text-eyebrow flex h-9 w-7 shrink-0 items-end justify-center rounded-[5px] border pb-0.5 font-extrabold"
              >
                {fileTag(file.name)}
              </span>
              <span className="grid min-w-0 flex-1">
                <span className="text-label truncate">{file.name}</span>
                <span className="text-secondary text-muted-foreground">{sizeText(file.size)}</span>
              </span>
              <button
                type="button"
                aria-label={t('remove', { name: file.name })}
                onClick={() => {
                  onRemove(file);
                }}
                className="hover:bg-muted flex size-11 shrink-0 items-center justify-center rounded-md"
              >
                <X aria-hidden="true" focusable="false" size={18} strokeWidth={1.8} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

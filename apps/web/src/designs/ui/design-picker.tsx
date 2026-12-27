import type { DesignManifest } from '../contract';
import { useDesign } from '../provider';
import './design-picker.css';

export function DesignPicker({
  designs,
  activeId,
  onSelect,
}: {
  designs: readonly DesignManifest[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="nx-design-picker" role="group" aria-label="Дизайн">
      {designs.map((manifest) => {
        const active = manifest.id === activeId;
        const preview = manifest.themePreview?.light;
        return (
          <button
            key={manifest.id}
            type="button"
            className="nx-design-tile"
            aria-label={`Дизайн ${manifest.name}`}
            aria-pressed={active}
            onClick={() => onSelect(manifest.id)}
          >
            <span
              className="nx-design-tile-preview"
              aria-hidden="true"
              style={{
                background: preview?.background ?? 'var(--nx-surface-2, #f8fafc)',
              }}
            >
              <span
                className="nx-design-tile-swatches"
                style={{ background: preview?.surface ?? 'var(--nx-surface, #fff)' }}
              >
                <i style={{ background: preview?.accent ?? 'var(--nx-primary, #1f4fff)' }} />
              </span>
            </span>
            <span className="nx-design-tile-copy">
              <b>{manifest.name}</b>
              <small>{manifest.description}</small>
              <em>{active ? 'выбран' : 'доступен'}</em>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function DesignSwitcher() {
  const { designId, manifests, selectDesign } = useDesign();
  return <DesignPicker designs={manifests} activeId={designId} onSelect={selectDesign} />;
}

import { useRef, useState } from 'react';
import './AddGuestModal.css';
import { CATEGORIES, DEFAULT_CATEGORY, isBuiltinCategory, normalizeCategory } from '../utils/constants';
import { PARTY_ROLE_COMPANION } from '../utils/partyRows';
import { useDialogFocusScope } from '../hooks/useDialogFocusScope';

/**
 * Modal for adding a new guest OR editing an existing one.
 *
 * Props:
 *   onAdd          — ({ name, category, diet }) => void   (新增模式)
 *   onUpdate       — (guestId, patch)           => void   (編輯模式)
 *   onClose        — () => void
 *   initialGuest   — Guest object (傳入時進入「編輯」模式)
 */
export default function AddGuestModal({ onAdd, onUpdate, onClose, initialGuest }) {
  const dialogRef = useRef(null);
  const nameInputRef = useRef(null);
  const isEditMode = Boolean(initialGuest);
  const isCompanion = isEditMode && initialGuest?.partyRole === PARTY_ROLE_COMPANION;
  const initialCategory = normalizeCategory(initialGuest?.category);
  const initialIsCustomCategory = initialCategory && !isBuiltinCategory(initialCategory);

  const [name, setName]             = useState(initialGuest?.name     ?? '');
  const [category, setCategory]     = useState(initialIsCustomCategory ? DEFAULT_CATEGORY : initialCategory);
  const [customCategory, setCustomCategory] = useState(initialIsCustomCategory ? initialCategory : '');
  const [diet, setDiet]             = useState(initialGuest?.diet     ?? '葷食');
  const [nameEdited, setNameEdited] = useState(initialGuest?.nameEdited === true);
  const [error, setError]           = useState('');

  useDialogFocusScope({ containerRef: dialogRef, initialFocusRef: nameInputRef, onClose });

  const resolvedCategory = category === DEFAULT_CATEGORY && customCategory.trim()
    ? customCategory.trim()
    : category;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('請填寫賓客姓名');
      return;
    }

    if (isEditMode) {
      onUpdate(initialGuest.id, {
        name: name.trim(),
        category: normalizeCategory(resolvedCategory),
        diet,
        ...(isCompanion ? { nameEdited } : {}),
      });
    } else {
      onAdd({ name: name.trim(), category: normalizeCategory(resolvedCategory), diet });
    }
    onClose();
  };

  const handleCategoryChange = (value) => {
    setCategory(value);
    if (value !== DEFAULT_CATEGORY) setCustomCategory('');
  };

  const handleBackdrop = (e) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div
      className="modal-backdrop"
      onClick={handleBackdrop}
      role="presentation"
      data-mobile-modal="true"
    >
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-guest-modal-title"
        tabIndex={-1}
      >
        <header className="modal__header">
          <h2 className="modal__title" id="add-guest-modal-title">
            {isEditMode ? '編輯賓客' : '新增賓客'}
          </h2>
          <button
            className="modal__close"
            onClick={onClose}
            aria-label="關閉"
          >
            ✕
          </button>
        </header>

        <form className="modal__form" onSubmit={handleSubmit} noValidate>
          {/* Name */}
          <div className="modal__field">
            <label className="modal__label" htmlFor="guest-name">
              姓名 <span className="modal__required">*</span>
            </label>
            <input
              ref={nameInputRef}
              id="guest-name"
              className={`modal__input ${error ? 'modal__input--error' : ''}`}
              type="text"
              value={name}
              onChange={e => { setName(e.target.value); setError(''); }}
              placeholder="請輸入賓客姓名"
              maxLength={30}
            />
            {error && <span className="modal__error">{error}</span>}

            {/* Name lock toggle — only visible when editing a companion */}
            {isCompanion && (
              <button
                type="button"
                id="btn-toggle-name-lock"
                className={`modal__name-lock-btn ${nameEdited ? 'modal__name-lock-btn--locked' : ''}`}
                onClick={() => setNameEdited(prev => !prev)}
                aria-pressed={nameEdited}
              >
                <span className="modal__name-lock-icon">{nameEdited ? '🔒' : '🔓'}</span>
                <span className="modal__name-lock-text">
                  {nameEdited ? '匯入時保留此名稱' : '匯入時將重置為預設名稱'}
                </span>
              </button>
            )}
          </div>

          {/* Category */}
          <div className="modal__field">
            <label className="modal__label" htmlFor="guest-category">關係分類</label>
            <select
              id="guest-category"
              className="modal__input modal__select"
              value={category}
              onChange={e => handleCategoryChange(e.target.value)}
            >
              {CATEGORIES.map(cat => (
                <option key={cat.id} value={cat.id}>{cat.label}</option>
              ))}
            </select>
            {category === DEFAULT_CATEGORY && (
              <div className="modal__subfield">
                <label className="modal__label" htmlFor="guest-custom-category">
                  自訂分類 <span className="modal__optional">選填</span>
                </label>
                <input
                  id="guest-custom-category"
                  className="modal__input"
                  type="text"
                  value={customCategory}
                  onChange={e => setCustomCategory(e.target.value)}
                  placeholder="例如：大學同學、親戚"
                  maxLength={16}
                />
              </div>
            )}
          </div>

          {/* Diet */}
          <div className="modal__field">
            <label className="modal__label" htmlFor="guest-diet">飲食</label>
            <select
              id="guest-diet"
              className="modal__input modal__select"
              value={diet}
              onChange={e => setDiet(e.target.value)}
            >
              <option value="葷食">🍖 葷食</option>
              <option value="素食">🥦 素食</option>
              <option value="清真">🌙 清真</option>
              <option value="其他">其他</option>
            </select>
          </div>

          {/* Actions */}
          <div className="modal__actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              id="btn-cancel-add-guest"
            >
              取消
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              id="btn-confirm-add-guest"
            >
              {isEditMode ? '儲存' : '新增'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

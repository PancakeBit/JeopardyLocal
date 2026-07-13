<script>
  // §6.1 clue edit modal: stage-800 slab, chunk border, hero shadow, no tilt.
  // Focus trap inside + Esc closes (§13). Editor-only context.
  let { title = 'Edit clue', clue, onSave, onCancel } = $props();

  // Intentional initial-value capture: the modal edits a draft, saved on "Save".
  // svelte-ignore state_referenced_locally
  let value = $state(clue.value);
  // svelte-ignore state_referenced_locally
  let text = $state(clue.clue);
  // svelte-ignore state_referenced_locally
  let answer = $state(clue.answer);

  let modalEl = $state(null);
  let clueField = $state(null);

  $effect(() => {
    clueField?.focus();
  });

  function save() {
    onSave({
      value: Math.max(1, Math.round(Number(value) || clue.value)),
      clue: text.trim(),
      answer: answer.trim(),
    });
  }

  function keydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
      return;
    }
    if (e.key !== 'Tab' || !modalEl) return;
    const focusables = modalEl.querySelectorAll('input, textarea, button');
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
</script>

<svelte:window onkeydown={keydown} />

<div class="backdrop">
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="clue-modal-title" bind:this={modalEl}>
    <h3 id="clue-modal-title">{title}</h3>
    <label>
      <span>Value</span>
      <input class="field" type="number" min="1" step="100" bind:value />
    </label>
    <label>
      <span>Clue</span>
      <textarea
        class="field"
        rows="3"
        placeholder="The clue read to contestants"
        bind:value={text}
        bind:this={clueField}
      ></textarea>
    </label>
    <label>
      <span>Answer</span>
      <input class="field" placeholder="Correct response (host only)" bind:value={answer} />
    </label>
    <div class="actions">
      <button type="button" class="btn" onclick={onCancel}>Cancel</button>
      <button type="button" class="btn btn-primary" onclick={save}>Save</button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    display: flex;
    align-items: center;
    justify-content: center;
    background: color-mix(in oklab, var(--color-stage-950) 80%, transparent);
    padding: 24px;
  }
  .modal {
    width: min(34rem, 100%);
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 24px;
    background: var(--color-stage-800);
    border: var(--border-chunk);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-hero);
  }
  h3 {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 400;
    color: var(--color-gold-400);
    font-size: 1.4rem;
    line-height: 1.15;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-weight: 700;
  }
  label span {
    color: var(--color-ink-300);
    font-size: 0.95rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  textarea.field {
    resize: vertical;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
  }
</style>

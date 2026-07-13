<script>
  // Copy-to-clipboard with the non-secure-context fallback (plain-http LAN).
  // Port of host.js copyText.
  let { text = '', label = 'Copy' } = $props();
  let copied = $state(false);
  let timer;

  function copy() {
    if (!text) return;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    copied = true;
    clearTimeout(timer);
    timer = setTimeout(() => (copied = false), 1500);
  }
</script>

<button type="button" class="btn btn-ghost copy" onclick={copy} aria-label="Copy {text}">
  {copied ? 'Copied!' : label}
</button>

<style>
  .copy {
    padding: 6px 14px;
    font-size: 0.95rem;
    min-height: 40px;
  }
</style>

/** Briques Web Audio partagées par le moteur et la musique. */

/** Enveloppe attaque rapide puis décroissance exponentielle. */
export function envelope(ctx: BaseAudioContext, t: number, attack: number, decay: number, amp: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(amp, 0.0001), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
}

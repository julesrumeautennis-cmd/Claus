import { setTimeout as delay } from 'node:timers/promises';
export class BudgetError extends Error {
  constructor(kind) {
    const messages = {
      size: 'Le budget disponible ne couvre pas cette demande. Tes réponses sont gardées.',
      busy: 'OpenRouter termine la facturation des demandes en cours. Réessaie dans un instant, ton brouillon est gardé.',
      key: 'Le plafond de dépenses de la clé de cette démo est atteint. Ton brouillon est gardé.',
      balance:
        'Le crédit disponible pour cette démo ne couvre pas la génération. Ton brouillon est gardé.',
    };
    super(messages[kind]);
    this.kind = kind;
  }
}
export async function fundedRequest(send, maxTokens, signal) {
  let triedWait = false,
    triedTokens = false;
  while (true) {
    const response = await send(maxTokens);
    if (response.status !== 402) return response;
    const { error } = await response.json().catch(() => ({}));
    const meta = error?.metadata ?? {};
    const msg = typeof error?.message === 'string' ? error.message : '';
    if (
      meta.limit_source === 'openrouter_in_flight_budget' ||
      meta.reason === 'in_flight_budget_exhausted'
    ) {
      const header = response.headers.get('retry-after');
      const wait =
        header == null
          ? 2000
          : /^\d+$/.test(header)
            ? +header * 1000
            : Date.parse(header) - Date.now();
      if (triedWait || !Number.isFinite(wait) || wait > 20000) throw new BudgetError('busy');
      triedWait = true;
      await delay(Math.max(0, wait), undefined, { signal });
      continue;
    }
    if (
      ['openrouter_key_limit', 'openrouter_workspace_limit', 'openrouter_guardrail_limit'].includes(
        meta.limit_source,
      )
    )
      throw new BudgetError('key');
    const offered = /can (?:only )?afford\s+([\d,]+)/i.exec(msg);
    const tokens = offered
      ? Number(offered[1].replaceAll(',', ''))
      : meta.reason === 'weight_exceeds_budget'
        ? Math.floor(maxTokens * 0.65)
        : 0;
    if (!triedTokens && tokens >= 1800 && tokens < maxTokens) {
      triedTokens = true;
      maxTokens = tokens;
      continue;
    }
    if (
      meta.reason === 'weight_exceeds_budget' ||
      offered ||
      /fewer max_tokens|request is too (large|expensive)/i.test(msg)
    )
      throw new BudgetError('size');
    throw new BudgetError('balance');
  }
}

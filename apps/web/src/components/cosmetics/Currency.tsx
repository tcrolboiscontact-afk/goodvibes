import { CURRENCY_LABEL, formatAmount, type Currency, type Price } from '@musicover/shared';

/** Disque doré ou Disque de diamant : petit vinyle dessiné (aucune image à charger). */
export function CurrencyIcon({ currency, size = 16 }: { currency: Currency; size?: number }) {
  const gold = currency === 'gold';
  const id = `mc-cur-${currency}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="inline-block shrink-0">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          {gold ? (
            <>
              <stop offset="0" stopColor="#fde68a" />
              <stop offset="0.5" stopColor="#f59e0b" />
              <stop offset="1" stopColor="#b45309" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#f0f9ff" />
              <stop offset="0.45" stopColor="#67e8f9" />
              <stop offset="1" stopColor="#a78bfa" />
            </>
          )}
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="11" fill={`url(#${id})`} />
      <circle cx="12" cy="12" r="8" fill="none" stroke="rgb(0 0 0 / 0.18)" strokeWidth="0.8" />
      <circle cx="12" cy="12" r="5.5" fill="none" stroke="rgb(0 0 0 / 0.14)" strokeWidth="0.8" />
      {gold ? (
        <circle cx="12" cy="12" r="2.6" fill="#7c2d12" />
      ) : (
        <path d="M12 8.6 15 12l-3 3.4L9 12z" fill="#fff" opacity="0.9" />
      )}
      <path d="M5 8a8 8 0 0 1 5-4" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** Montant avec son icône ; le nom complet est lu par les lecteurs d'écran. */
export function Amount({ price, size = 16, className = '' }: { price: Price; size?: number; className?: string }) {
  const label = price.amount > 1 ? CURRENCY_LABEL[price.currency].many : CURRENCY_LABEL[price.currency].one;
  return (
    <span className={`inline-flex items-center gap-1 tabular-nums ${className}`}>
      <CurrencyIcon currency={price.currency} size={size} />
      <span aria-hidden>{formatAmount(price.amount)}</span>
      <span className="sr-only">
        {formatAmount(price.amount)} {label}
      </span>
    </span>
  );
}

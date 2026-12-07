import { SELLER } from '../data/club.js'
import { t } from '../lib/i18n.jsx'

// Реквизиты продавца внизу каждой страницы (требование VID для торговли через интернет).
export default function Requisites() {
  const s = SELLER
  return (
    <address className="w-full basis-full space-y-0.5 pb-4 not-italic leading-relaxed text-neutral-500" style={{ fontStyle: 'normal' }}>
      <p>
        {s.name}, {t('самозанятый (saimnieciskās darbības veicējs)')} · {t('Код налогоплательщика (2-я часть):')} {s.regCodePart2}
        {s.pvn && <> · {t('PVN номер:')} {s.pvn}</>}
      </p>
      <p>
        {t('Адрес:')} {s.declaredAddress} · {t('Место деятельности:')} {s.placeOfBusiness}
      </p>
      <p>
        <a href={`tel:${s.phone.replace(/\s/g, '')}`} className="hover:text-white">{s.phone}</a>
        {' · '}
        <a href={`mailto:${s.email}`} className="hover:text-white">{s.email}</a>
      </p>
    </address>
  )
}

import { InView, SectionLabel, SectionTitle } from '@ad/ui'
import { checkedLabel, type DataLabel } from '@/content/assetra/data-labels'
import { t, tf } from '@/content/assetra/i18n'

// The data label (content/assetra/data-labels.ts): what a product stores, for how long, how it is
// erased, who sees it and where it goes. `DataLabelCard` is the pane alone, so any page (a product's
// own landing too) can place it; `DataLabelSection` is the pane in a numbered website section.
// Styles: `.dl-*` at the end of packages/ui/styles/hrana.css.

export function DataLabelCard({ label }: { label: DataLabel }) {
  return (
    <div className="dl glass rv" role="group" aria-label={tf('Datový štítek: {product}', { product: label.product })}>
      <div className="dl-head">
        <span className="dl-k"><i aria-hidden="true" />{t('Datový štítek')} · {label.product}</span>
        <span className="dl-k">{t('Podle kódu aplikace')} · {checkedLabel(label.checked)}</span>
      </div>
      <dl className="dl-rows">
        {label.rows.map((r) => (
          <div key={r.key} className="dl-row" data-key={r.key}>
            <dt>{r.q}</dt>
            <dd>
              <b>{r.a}</b>
              <span>{r.text}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function DataLabelSection({ label, num, id = 'data' }: { label: DataLabel; num: string; id?: string }) {
  return (
    <InView className="sec" id={id}>
      <div className="w">
        <SectionLabel num={num}>{t('Vaše data')}</SectionLabel>
        <SectionTitle>{label.title}</SectionTitle>
        <p className="lead dl-lead rv">{label.lead}</p>
        <DataLabelCard label={label} />
      </div>
    </InView>
  )
}

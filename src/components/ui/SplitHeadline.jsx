/**
 * A headline whose words rise one after another (see `.split-rise` in
 * index.css). Screen readers get the plain text once; the animated words are
 * hidden from them. With reduced motion the words simply sit in place.
 */
export default function SplitHeadline({ as: Tag = 'h1', text, className = '' }) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean)
  return (
    <Tag className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="split-rise">
        {words.map((word, i) => (
          <span key={`${i}-${word}`} style={{ '--i': i }}>{word}</span>
        )).flatMap((el, i) => (i ? [' ', el] : [el]))}
      </span>
    </Tag>
  )
}

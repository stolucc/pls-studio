// A card's own model on the Model tab (cardPictures.ts): the diagram, a key to its shapes, and the model in words.

import type { CardPicture } from './cardPictures';
import { PathDiagram } from './PathDiagram';

export function CardPictureView({
  pic,
  idPrefix,
  empty,
  shapes,
}: {
  pic: CardPicture | null;
  idPrefix: string;
  /** What to choose before there is a model to draw. */
  empty: string;
  /** What the circles and ellipses stand for in this model. */
  shapes: string;
}) {
  if (!pic) return <div className="hint">{empty}</div>;
  return (
    <div className="mix-picture">
      <div className="mix-section-title">The model</div>
      <PathDiagram panels={pic.panels} idPrefix={idPrefix} />
      <div className="hint">{shapes}</div>
      <ul className="mix-explain">
        {pic.sentences.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

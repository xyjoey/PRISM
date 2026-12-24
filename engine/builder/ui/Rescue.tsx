import { Component, type ReactNode } from 'react';
import { BundleError, describeNote, type Note } from '../../bundle/index.ts';
import { downloadProject, openZip } from '../../online/transfer.ts';
import type { Session } from '../model/session.ts';
import { FileButton } from './files.tsx';
import { firstLocale, translator } from './words.ts';

interface Props {
  session: Session;
  children: ReactNode;
}

/** Takes the place of the Builder when it cannot be drawn. What is wrong can be in the content, and then a reload does not help. */
export default class Rescue extends Component<Props, { hasFailed: boolean; note?: Note }> {
  override state: { hasFailed: boolean; note?: Note } = { hasFailed: false };

  static getDerivedStateFromError = () => ({ hasFailed: true });

  goOn() {
    // It can also be the place that was open
    window.history.replaceState(null, '', window.location.pathname);
    this.setState({ hasFailed: false, note: undefined });
  }

  async open(file: File) {
    const { session } = this.props;
    try {
      const { files } = await openZip(file);
      await session.keep();
      session.change(translator(firstLocale())('openProject'), files);
      this.goOn();
    } catch (error) {
      if (!(error instanceof BundleError)) throw error;
      this.setState({ note: error.note });
    }
  }

  override render() {
    const { session, children } = this.props;
    const { hasFailed, note } = this.state;
    if (!hasFailed) return children;

    const locale = firstLocale();
    const t = translator(locale);
    const { files, past } = session.store.getState();
    return (
      <div className="message">
        <h1>{t('stopped')}</h1>
        <p>{t('stoppedText')}</p>
        <div className="row">
          <button type="button" className="main" onClick={() => this.goOn()}>{t('tryAgain')}</button>
          {past.length > 0 && <button type="button" onClick={() => { session.undo(); this.goOn(); }}>{t('undo')}</button>}
          <button type="button" onClick={() => void downloadProject(files)}>{t('saveProject')}</button>
          <FileButton accept=".zip" onFile={(file) => void this.open(file)}>{t('openProject')}</FileButton>
        </div>
        {note && <p role="alert">{describeNote(note, locale)}</p>}
      </div>
    );
  }
}

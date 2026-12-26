import { en } from '../i18n/en';

export function NotFound({ title = en.notFound.title, body = en.notFound.body }: { title?: string; body?: string }) {
  return (
    <main id="main" className="page page--narrow">
      <div className="empty-state">
        <h1>{title}</h1>
        <p className="muted">{body}</p>
        <a className="button button--medium" href="#/">
          {en.notFound.home}
        </a>
      </div>
    </main>
  );
}

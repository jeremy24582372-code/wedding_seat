import './PageHeader.css';

export default function PageHeader({ title, description, actions, status }) {
  return (
    <header className="page-header">
      <div className="page-header__copy">
        <div className="page-header__title-row">
          <h2>{title}</h2>
          {status ? <span className="page-header__status">{status}</span> : null}
        </div>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="page-header__actions">{actions}</div> : null}
    </header>
  );
}

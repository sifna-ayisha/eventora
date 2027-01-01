export function EventCardSkeleton() {
  return (
    <div className="ev-card" aria-hidden="true">
      <div className="ev-card-media ev-skeleton" />
      <div className="ev-card-body">
        <div className="ev-skeleton" style={{ width: "42%", height: 14 }} />
        <div className="ev-skeleton" style={{ width: "86%", height: 22 }} />
        <div className="ev-skeleton" style={{ width: "64%", height: 16 }} />
        <div
          className="ev-card-footer"
          style={{ display: "flex", justifyContent: "space-between" }}
        >
          <div className="ev-skeleton" style={{ width: "40%", height: 14 }} />
          <div className="ev-skeleton" style={{ width: "22%", height: 14 }} />
        </div>
      </div>
    </div>
  );
}

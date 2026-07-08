import { EXPLORER_TX } from "../config";
import { shortAddr, toXlm, type DonationEvent } from "../lib/stellar";

export default function DonationFeed({
  donations,
  myAddress,
}: {
  donations: DonationEvent[];
  myAddress?: string | null;
}) {
  return (
    <div className="feed">
      <div className="feed__head">
        <h3>Live activity</h3>
        <span className="feed__pill">
          <span className="feed__dot" /> streaming events
        </span>
      </div>

      {donations.length === 0 ? (
        <p className="feed__empty">No donations yet — be the first to back this mission.</p>
      ) : (
        <ul className="feed__list">
          {donations.map((d) => {
            const mine = myAddress && d.donor === myAddress;
            return (
              <li key={d.id} className={`feed__item${mine ? " feed__item--mine" : ""}`}>
                <div className="feed__avatar">{d.donor.slice(1, 3)}</div>
                <div className="feed__body">
                  <span className="feed__who">
                    {mine ? "You" : shortAddr(d.donor)}
                    <span className="feed__verb"> donated</span>
                  </span>
                  <a
                    className="feed__tx"
                    href={`${EXPLORER_TX}/${d.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {shortAddr(d.txHash, 5)} ↗
                  </a>
                </div>
                <div className="feed__amt">+{toXlm(d.amountStroops).toLocaleString()} XLM</div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

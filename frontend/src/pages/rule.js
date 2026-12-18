import Navbar from "../components/navbar";
import "../css/rule.css";
import useBookingRules, {
  formatDurationMinutes,
  formatWeekdays,
} from "../hooks/useBookingRules";

function Rule() {
  const { rules, error } = useBookingRules();
  const serviceDays = rules ? formatWeekdays(rules.allowedWeekdays) : "กำลังโหลด...";

  return (
    <div className="rule-page">
      <Navbar />

      <main className="rule-container">
        <section className="rule-hero">
          <span className="rule-label">BOOKING CSTU</span>
          <h1>ข้อกำหนดการใช้ห้องประชุม</h1>
          <p>
            โปรดอ่านและปฏิบัติตามกฎการใช้ห้องประชุม
            เพื่อให้ทุกคนสามารถใช้พื้นที่ร่วมกันได้อย่างเหมาะสม
          </p>
        </section>
        {error && <p role="alert">{error}</p>}

        <section className="rule-content">
          <div className="rule-heading">
            <span className="rule-heading-icon">📋</span>
            <div>
              <h2>กฎการใช้ห้องประชุม</h2>
              <p>Room Usage Rules</p>
            </div>
          </div>

          <div className="rule-list">
            <article className="rule-item">
              <span className="rule-number">01</span>
              <div>
                <h3>วันและเวลาที่เปิดให้จอง</h3>
                <p>
                  {rules
                    ? `จองได้${serviceDays} เวลา ${rules.openTime}–${rules.closeTime} น. และจองล่วงหน้าได้ไม่เกิน ${rules.maxAdvanceMonths} เดือน`
                    : "กำลังโหลดเงื่อนไขการจอง..."}
                </p>
                <ul className="rule-sublist">
                  <li>
                    {rules
                      ? `ระยะเวลาจองอย่างน้อย ${formatDurationMinutes(rules.minBookingMinutes)} และสูงสุด ${formatDurationMinutes(rules.maxBookingMinutes)} ต่อครั้ง โดยเพิ่มครั้งละ ${formatDurationMinutes(rules.bookingIntervalMinutes)}`
                      : "กำลังโหลดระยะเวลาจอง..."}
                  </li>
                  <li>
                    {rules
                      ? `จองได้ไม่เกิน ${rules.quotaMinutes / 60} ชั่วโมงต่อเดือน`
                      : "กำลังโหลดโควตาจอง..."}
                  </li>
                </ul>
              </div>
            </article>

            <article className="rule-item">
              <span className="rule-number">02</span>
              <div>
                <h3>งดรับประทานอาหารและเครื่องดื่ม</h3>
                <p>
                  ไม่อนุญาตให้นำอาหารและเครื่องดื่มเข้ามารับประทานภายในห้องประชุม
                </p>
              </div>
            </article>

            <article className="rule-item">
              <span className="rule-number">03</span>
              <div>
                <h3>รักษาความสงบ</h3>
                <p>
                  กรุณาลดระดับเสียง และหลีกเลี่ยงการส่งเสียงรบกวนผู้อื่น
                </p>
              </div>
            </article>

            <article className="rule-item">
              <span className="rule-number">04</span>
              <div>
                <h3>ห้ามจองที่นั่งหรือพื้นที่ไว้ล่วงหน้าโดยไม่ใช้งาน</h3>
                <p>
                  ไม่อนุญาตให้วางสิ่งของหรือกันที่นั่งและพื้นที่ภายในห้องไว้
                  เพื่อให้ผู้อื่นสามารถใช้พื้นที่ได้อย่างทั่วถึง
                </p>
              </div>
            </article>

            <article className="rule-item">
              <span className="rule-number">05</span>
              <div>
                <h3>ยืนยันการเข้าใช้งานห้อง</h3>
                <p>
                  {rules
                    ? `ผู้จองต้องเช็กอินในวันที่จอง ตั้งแต่ก่อนเวลาเริ่มจอง ${rules.checkInGraceMinutes} นาที จนถึงหลังเวลาเริ่ม ${rules.checkInGraceMinutes} นาที`
                    : "กำลังโหลดเงื่อนไขเช็กอิน..."}
                </p>

               
              </div>
            </article>

            <article className="rule-item">
              <span className="rule-number">06</span>
              <div>
                <h3>ยกเลิกการจองล่วงหน้า</h3>
                <p>
                  หากไม่ต้องการใช้ห้องแล้ว กรุณายกเลิกการจองล่วงหน้า
                  อย่างน้อย {rules ? rules.cancelLimitMinutes : "..."} นาทีก่อนเวลาเริ่มจอง
                </p>
              </div>
            </article>

            <article className="rule-item rule-item-warning">
              <span className="rule-number">07</span>
              <div>
                <h3>ไม่ยืนยันการเข้าใช้งานตามเวลาที่กำหนด</h3>
                <p>
                  หากไม่เช็กอินภายในช่วงเวลาที่กำหนด ระบบจะบันทึกจำนวนครั้งที่ไม่มาใช้งานของผู้ใช้
                </p>
              </div>
            </article>

            <article className="rule-item rule-item-warning">
              <span className="rule-number">08</span>
              <div>
                <h3>การระงับสิทธิ์การจอง</h3>
                <p>
                  เมื่อมีสถานะ ไม่มาใช้งาน เกิน{" "}
                  {rules ? rules.noShowsBeforeSuspension : "..."} ครั้ง
                  จะถูกระงับสิทธิ์การจองห้องเป็นเวลา{" "}
                  {rules ? rules.suspensionDays : "..."} วัน
                </p>
              </div>
            </article>
          </div>

          <section className="rule-contact">
            <div className="rule-contact-icon">☎</div>
            <div className="rule-contact-text">
              <h2>ต้องการความช่วยเหลือ?</h2>
              <p>
                หากพบปัญหาหรือมีข้อสงสัยเกี่ยวกับการจองห้องประชุม
                กรุณาติดต่อเจ้าหน้าที่
              </p>
              <a href="tel:02XXXXXXXX">02-xxx-xxxx</a>
            </div>
          </section>

          <p className="rule-footer-note">
            กรุณาปฏิบัติตามข้อกำหนด
            เพื่อรักษาสิทธิ์ในการจองและการใช้ห้องประชุมร่วมกัน
          </p>
        </section>
      </main>
    </div>
  );
}

export default Rule;

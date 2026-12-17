import { Icon } from "@/components/panel/icon";
import { SectionHeading } from "./parts";

const QUESTIONS = [
  {
    question: "التطبيق آمن؟",
    answer:
      "إي. ما بيطلب غير صلاحية الإشعارات. وتحذير Play Protect بيطلع لأي تطبيق بيتثبّت من برّا المتجر، مو لأن فيه شي.",
  },
  {
    question: "كيف بحدّث التطبيق؟",
    answer:
      "أغلب التحديثات بتنزل لحالها لما تفتح التطبيق. وإذا في نسخة جديدة لازم تتحمّل، التطبيق بيخبرك وبيعطيك رابط التحميل.",
  },
  {
    question: "كيف بدفع؟",
    answer:
      "كاش لما تستلم طلبك، للمندوب أو بالمحل. ما في دفع إلكتروني جوّا التطبيق، وإذا المحل بيقبل طرق تانية بيكتبها بصفحته.",
  },
  {
    question: "شو بصير إذا طلبي ما وصل؟",
    answer:
      'بعد ما المحل يسلّم، التطبيق بيسألك "وصلك طلبك؟". إذا جاوبت "لا"، بتنفتح شكوى لحالها، والإدارة بتتابعها مع المحل خلال 24 ساعة.',
  },
];

export function Faq() {
  return (
    <section
      id="faq"
      className="scroll-mt-16 bg-surface px-4 py-12 lg:scroll-mt-21 lg:px-8 lg:py-22"
    >
      <div className="mx-auto flex max-w-[880px] flex-col gap-5 lg:gap-8">
        <SectionHeading title="الأسئلة الشائعة" />
        <div className="divide-y divide-line rounded-[20px] bg-brand-50 px-4 py-1 lg:rounded-xl lg:px-8 lg:py-2">
          {QUESTIONS.map(({ question, answer }, index) => (
            // The shared name keeps one answer open at a time.
            <details key={question} name="faq" open={index === 0} className="group">
              <summary className="focus-ring flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 [&::-webkit-details-marker]:hidden">
                <h3 className="text-base leading-normal font-bold lg:text-lg lg:leading-normal">
                  {question}
                </h3>
                <span className="flex size-9 flex-none items-center justify-center rounded-full bg-brand-100 text-brand-500 group-open:rotate-180 group-open:bg-brand-500 group-open:text-on-brand">
                  <Icon name="chevronDown" stroke={2.2} />
                </span>
              </summary>
              <p className="pe-2 pb-[18px] text-[15px] leading-[1.75] text-ink-muted lg:pe-13 lg:pb-5 lg:text-base lg:leading-[1.75]">
                {answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

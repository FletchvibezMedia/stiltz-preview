const escape = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const captainLetter = [
  'To Stiltz Home Elevators',
  'I am writing to express my deepest gratitude and honor for the home elevator that you have recently gave me and installed in my home.',
  'Navigating the stairs had become a daily source of danger and immense stress for both my family and me.',
  'Having this elevator has truly has provided us with peace of mind',
  'And also has given me my freedom back',
  'I also want to give special recognition to Joe who started the process….. Along with Shawn and Allen the engineer and installer….',
  'They were fantastic from start to finish-',
  'They were caring, professional, highly skilled, and deeply experienced.',
  'It is rare to see people with such genuine passion for their work…',
  'The kindness and dedication from Stiltz helped me tremendously throughout the whole process…..',
  'Furthermore, the elevator itself is of extreme quality and looks absolutely beautiful in our home.',
  'Thank you again for everything you have done for my family and me….',
  'I am truly humbled to receive such incredible kindness and support.',
  'With sincere gratitude,'
];
export function renderCaptainLetter() {
  return `<article class="testimonial-story captain-letter" id="captain-rob-reul"><p class="testimonial-kicker">Peace of mind. Freedom at home.</p><h2>A letter from Captain Rob</h2><blockquote>${captainLetter.map(p=>`<p>${escape(p)}</p>`).join('')}</blockquote><footer><b>Captain Rob Reul #103</b><span>Stiltz of Florida customer</span></footer></article>`;
}
const reviewArrow = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
export function renderTestimonialCarousel(testimonialHTML, customReviews = null) {
  const reviews = customReviews || [{quote:'Navigating the stairs had become a daily source of danger and immense stress for both my family and me. … They were caring, professional, highly skilled, and deeply experienced.',name:'Captain Rob Reul #103',location:'Stiltz of Florida customer',href:'testimonials/#captain-rob-reul',link:'Read Captain Rob’s full letter'}];
  if (!customReviews) for (const article of testimonialHTML.matchAll(/<article class="testimonial-story [^"]*">([\s\S]*?)<\/article>/g)) {
    const quote=article[1].match(/<blockquote>([\s\S]*?)<\/blockquote>/)?.[1];
    const name=article[1].match(/<b>([\s\S]*?)<\/b>/)?.[1];
    const location=article[1].match(/<footer>[\s\S]*?<span>([\s\S]*?)<\/span>/)?.[1];
    if (quote && name && location) reviews.push({quote,name,location,href:'testimonials/',link:'Read more customer stories'});
  }
  if (!reviews.length && customReviews) return '';
  if (!reviews.length) throw new Error('Existing customer testimonials were not found');
  return `<section class="home-testimonials" aria-labelledby="home-testimonials-title" aria-roledescription="carousel" data-testimonial-carousel>
<div class="home-testimonials-intro"><p class="brand-kicker">From Florida homeowners</p><h2 id="home-testimonials-title">More freedom.<br><em>In their own words.</em></h2><p>Real experiences from the people who put their trust in Stiltz of Florida.</p><a href="testimonials/">Explore all testimonials ${reviewArrow}</a></div>
<div class="home-testimonials-panel"><div class="home-testimonials-stage">${reviews.map((r,i)=>`<article class="home-testimonial-slide" role="group" aria-roledescription="slide" aria-label="${i+1} of ${reviews.length}" aria-hidden="${i?'true':'false'}" ${i?'inert':''}>
<blockquote>“${customReviews?escape(r.quote):i?r.quote:escape(r.quote)}”</blockquote><p class="home-testimonial-author"><strong>${customReviews?escape(r.name):i?r.name:escape(r.name)}</strong><span>${customReviews?escape(r.location):i?r.location:escape(r.location)}</span></p><a href="${r.href}">${r.link} ${reviewArrow}</a></article>`).join('')}</div>
<div class="home-testimonials-controls" hidden><div><button type="button" data-review-prev aria-label="Previous testimonial"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button><span data-review-count aria-hidden="true">1 / ${reviews.length}</span><button type="button" data-review-next aria-label="Next testimonial"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg></button></div><button type="button" data-review-pause>Pause rotation</button></div><p class="review-sr-only" data-review-status role="status" aria-live="polite" aria-atomic="true"></p></div></section>`;
}

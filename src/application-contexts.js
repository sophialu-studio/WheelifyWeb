// Intended applications are distinct from recorded demonstrations.
export const APPLICATION_CONTEXTS = Object.freeze([
 {id:'home',title:'Home layouts',description:'Wheelchair users can compare furniture arrangements and identify constrained passages.'},
 {id:'public',title:'Public interiors',description:'Designers can examine how seating and furniture affect routes through shared spaces.'},
 {id:'library',title:'Libraries & larger rooms',description:'Assess circulation between shelves, tables and corridors in a larger spatial model.'}
]);
export const APPLICATION_CONTEXTS_MARKUP = `
 <div class="application-contexts-layout">
  <header class="application-contexts-header">
   <h2>Room accessibility,<br><em>across settings.</em></h2>
   <p>A practical starting point for affordable indoor-access assessment.<br><strong>Use a compatible phone, without dedicated scanning equipment.</strong></p>
  </header>
  <div class="application-contexts-grid">${APPLICATION_CONTEXTS.map(item=>`
   <article class="application-context-card" data-context="${item.id}">
    <h3>${item.title}</h3><p>${item.description}</p>
   </article>`).join('')}
  </div>
  <p class="application-contexts-scope">Compare spatial arrangements and identify where closer access checks are needed.</p>
 </div>`;
export function createApplicationContexts({host}={}){
 if(!host)return;
 host.innerHTML=APPLICATION_CONTEXTS_MARKUP;
 // Entry, exit, reduced motion and reading time belong to the shared story controller.
}

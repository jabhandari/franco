"""Built-app visual check; fixture API only, no PostgreSQL/server claims.
Run: python3 docs/evidence/fra-150/browser-check.py before|after
Requires installed Python Playwright + Chromium and npm run preview on :4173.
"""
import copy, json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

PHASE = sys.argv[1]
OUT = Path(__file__).parent
BASE = sys.argv[2] if len(sys.argv)>2 else 'http://127.0.0.1:4173'
RUN = dict(id='fra150-fixture', game='french_expedition', combo=1, best_combo=1,
 lives=3, lives_left=3, minutes=None, score=1, answered=1,
 started_at='2026-11-15T12:00:00Z', server_now='2026-11-15T12:01:00Z',
 expires_at=None, ended_at=None, status='active', end_reason=None,
 expedition=dict(step=1,phase='fork',route='start',reward=1,combo=1,wager=False,
 provisions=dict(loupe=1,second_chance=1,dictionary=1), bounties=[], misses=[],
 bountiesCleared=0,bossesBeaten=0,trail=[dict(kind='success',step=1,level='A1',points=1,combo=1)]))
QUESTION = dict(id='fixture-question',level='A1',type='multiple_choice',kind='choice',
 prompt='Choose the French greeting.',context=None,instructions=None,audio_url=None,
 choices=[dict(id='a',text='Bonjour'),dict(id='b',text='Merci')])
SUMMARY = dict(best=0,active=None,records=[],verb_best=0,verb_active=None,expedition_best=0,expedition_active=RUN)

class Fixtures:
 def __init__(self): self.run=copy.deepcopy(RUN); self.requests=[]
 def respond(self,route):
  req=route.request; path=req.url.split('/api',1)[1].split('?')[0]; data=req.post_data_json if req.post_data else {}
  self.requests.append(dict(method=req.method,path=path,data=data))
  if path=='/me': body=dict(user=dict(id='fixture-user',email='fixture@example.test',name='Voyageur',first_name='Voyageur',last_name=None),profile=dict(current_level='A1'),skills=[],concepts=[])
  elif path=='/me/streak': body=dict(current_streak=0,longest_streak=0,days=[])
  elif path=='/me/puzzles': body=SUMMARY
  elif path.endswith('/route'):
   self.run['expedition'].update(phase='question',route=data['route'],wager=data['wager'],reward=6 if data['wager'] else 3 if data['route']=='hard' else 1)
   body=dict(run=self.run,question=QUESTION)
  elif path.endswith('/answer'):
   correct=data['response']=='a'; self.run['answered']+=1
   self.run['score']+=self.run['expedition']['reward'] if correct else 0
   self.run['lives_left']-=0 if correct else 1
   self.run['expedition'].update(step=2,phase='fork')
   body=dict(run=self.run,question=None,correct=correct,reveal='Bonjour',points=self.run['expedition']['reward'] if correct else 0,livesLost=0 if correct else 1)
  elif path.endswith('/end'):
   self.run.update(status='abandoned',end_reason='left'); body=dict(run=self.run,question=None)
  elif path.endswith('/fra150-fixture'): body=dict(run=self.run,question=QUESTION if self.run['expedition']['phase']=='question' else None)
  else: raise AssertionError('Unexpected API call: '+path)
  route.fulfill(status=200,json=body)

def enter(browser,width,theme,question=False):
 context=browser.new_context(viewport=dict(width=width,height=960),reduced_motion='reduce',color_scheme=theme)
 context.add_init_script("sessionStorage.setItem('franco_auth_token','fixture-token');localStorage.setItem('franco_theme',"+json.dumps(theme)+");")
 fixtures=Fixtures()
 if question: fixtures.run['expedition'].update(phase='question',route='hard',reward=6,wager=True)
 context.route('**/api/**',fixtures.respond)
 page=context.new_page(); errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
 page.goto(BASE+'/app/puzzles');page.get_by_role('button',name='Resume or restart').click()
 page.get_by_role('button',name='Resume expedition',exact=True).click()
 page.get_by_role('heading',name=QUESTION['prompt'] if question else 'Choose your next path.').wait_for()
 page.evaluate('document.fonts.ready')
 page.evaluate('window.scrollTo(0, 0)')
 return context,page,fixtures,errors

METRICS = """() => {
 const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
 const map=document.querySelector('.expedition-map'),sheet=document.querySelector('.expedition-map-sheet');
 return {map:rect(map),sheet:rect(sheet),stage:rect(document.querySelector('.expedition-map-stage')),
  top:rect(document.querySelector('.expedition-map-top')),caption:rect(document.querySelector('.expedition-map-caption')),
  title:rect(document.querySelector('.expedition-fork-title')),
  position:getComputedStyle(sheet).position,overflow:document.documentElement.scrollWidth>innerWidth,
  cards:[...document.querySelectorAll('.expedition-route')].map(e=>({rect:rect(e),label:e.innerText,button:rect(e.querySelector('button')),art:rect(e.querySelector('.expedition-route-art')),arrow:rect(e.querySelector('.expedition-route-main > svg'))})),
  clipped:[...sheet.querySelectorAll('button,small,strong,p,.expedition-route-art,.expedition-route-main > svg')].filter(e=>{
   const r=e.getBoundingClientRect(),m=map.getBoundingClientRect();return r.y<m.y||r.bottom>m.bottom||r.x<m.x||r.right>m.right;
  }).map(e=>e.textContent||e.tagName)};
}"""
results=[]
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
 for width in ([390] if PHASE=='cards' else [] if PHASE=='baseline' else [1536,390] if PHASE=='before' else [1536,390,360,520,521,768,800,801,1024,1280,1600]):
  for theme in ['light','dark']:
   context,page,fixtures,errors=enter(browser,width,theme)
   metrics=page.evaluate(METRICS);results.append(dict(width=width,theme=theme,**metrics,errors=errors))
   if width in [1536,390]: page.screenshot(path=str(OUT/f'{PHASE}-{width}-{theme}.png'),full_page=True)
   if PHASE in ['after','cards']:
    assert not errors, errors
    assert not metrics['overflow'], (width,theme,'horizontal overflow')
    assert not metrics['clipped'], (width,theme,metrics['clipped'])
    assert metrics['position'] in ['static','relative'], metrics
    assert metrics['sheet']['y']>=metrics['stage']['bottom'], metrics
    assert page.locator('.expedition-map-encounter').count()==0
    assert metrics['caption']['y']>=metrics['sheet']['bottom'], metrics
    assert len(metrics['cards'])==3
    assert all(c['art']['height']>=85.9 for c in metrics['cards']), (width,theme,metrics['cards'])
    for route in ['Take it easy','Push onward','Make camp']:
     assert page.get_by_role('button',name=route+':',exact=False).is_visible()
    # Mobile expansion must retain the flow sheet and caption.
    if width==390:
     for kind in ['easy','hard','camp']:
      page.locator('.expedition-route.is-'+kind).evaluate("e => e.scrollIntoView({block:'center'})")
      page.screenshot(path=str(OUT/f'after-card-{kind}-390-{theme}.png'))
     page.get_by_role('button',name='View full trail').click()
     expanded=page.evaluate(METRICS);assert not expanded['clipped'] and not expanded['overflow']
     page.screenshot(path=str(OUT/f'after-expanded-390-{theme}.png'),full_page=True)
     page.get_by_role('button',name='Focus on me').click()
   print(PHASE,width,theme,'sheet',metrics['position'],'clipped',len(metrics['clipped']),'overflow',metrics['overflow'])
   context.close()
   browser.close()
   browser=p.chromium.launch(headless=True,args=['--no-sandbox'])
 # Exercise real UI event handlers with fixture responses; route rules have separate node tests.
 if PHASE=='after':
  for route,wager in [('easy',False),('hard',False),('hard',True),('camp',False)]:
   context,page,fixtures,errors=enter(browser,390,'dark')
   if wager:
    page.get_by_role('button',name='Double or nothing?').click()
    assert page.get_by_role('button',name='Double or nothing ON').get_attribute('aria-pressed')=='true'
   page.get_by_role('button',name={'easy':'Take it easy:','hard':'Push onward:','camp':'Make camp:'}[route],exact=False).click()
   page.get_by_role('heading',name=QUESTION['prompt']).wait_for()
   route_request=next(r for r in fixtures.requests if r['path'].endswith('/route'))
   assert route_request['data']==dict(route=route,wager=wager)
   if route=='hard' and wager:
    page.screenshot(path=str(OUT/f'{PHASE}-question-390-dark.png'),full_page=True)
   page.get_by_role('button',name='A Bonjour').click()
   page.get_by_role('button',name='Choose your path',exact=True).wait_for()
   if route=='hard' and wager: page.screenshot(path=str(OUT/f'{PHASE}-feedback-390-dark.png'),full_page=True)
   page.get_by_role('button',name='Choose your path',exact=True).click()
   page.get_by_role('heading',name='Choose your next path.').wait_for()
   page.get_by_role('button',name='End run',exact=True).click()
   page.get_by_role('heading',name='Expedition ended.').wait_for()
   if route=='hard' and wager: page.screenshot(path=str(OUT/f'{PHASE}-result-390-dark.png'),full_page=True)
   assert not errors, errors
   results.append(dict(interaction=route,wager=wager,requests=fixtures.requests,errors=errors))
   context.close()
 if PHASE=='baseline':
  context,page,fixtures,errors=enter(browser,390,'dark',question=True)
  page.screenshot(path=str(OUT/'baseline-question-390-dark.png'),full_page=True)
  page.get_by_role('button',name='A Bonjour').click()
  page.get_by_role('button',name='Choose your path',exact=True).wait_for()
  page.screenshot(path=str(OUT/'baseline-feedback-390-dark.png'),full_page=True)
  page.get_by_role('button',name='Choose your path',exact=True).click()
  page.get_by_role('button',name='End run',exact=True).click()
  page.get_by_role('heading',name='Expedition ended.').wait_for()
  page.screenshot(path=str(OUT/'baseline-result-390-dark.png'),full_page=True)
  assert not errors, errors
  context.close()
 browser.close()
(OUT/f'{PHASE}-metrics.json').write_text(json.dumps(results,indent=2)+'\n')

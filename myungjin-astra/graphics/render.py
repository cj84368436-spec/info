"""Bake the 3D process loops for low-power browsers. Run from project root with the app running."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import base64,os
assets=Path('site/assets')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--enable-unsafe-swiftshader'])
    a=b.new_page()
    a.goto(os.getenv('MJ_RENDER_URL','http://localhost:3000/'))
    a.evaluate('async()=>{window.paint=(await import("/assets/metal.js?render")).paint}')
    for i in range(5):
        for t in [0,1]:
            data=a.evaluate('([i,t])=>paint(i,t,false).toDataURL("image/webp",.94)',[i,t])
            (assets/f'work{i}-{t}.webp').write_bytes(base64.b64decode(data.split(',')[1]))
        if i<4:
            data=a.evaluate("""i=>{
              const canvas=document.createElement('canvas')
              canvas.width=550*5
              canvas.height=312*8
              const ctx=canvas.getContext('2d')
              for(let n=0;n<40;n++){
                const frame=paint(i,n/39,true)
                ctx.drawImage(frame,n%5*550,Math.floor(n/5)*312,550,312)
              }
              return canvas.toDataURL('image/webp',.90)
            }""",i)
            (assets/f'process{i}.webp').write_bytes(base64.b64decode(data.split(',')[1]))
        print('Rendered',i,flush=True)

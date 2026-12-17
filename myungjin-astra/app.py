import os, re, io, sqlite3, secrets, time, threading, hmac, json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from collections import Counter
from flask import Flask, request, session, render_template, send_file, send_from_directory, abort, redirect, g
from waitress import serve

base=Path(__file__).resolve().parent
live=os.getenv("MJ_LIVE")=="1"
password=os.getenv("MJ_ADMIN_PASSWORD","")
origin=os.getenv("MJ_URL","").rstrip("/")
if live and (len(password)<16 or not origin.startswith("https://")):
    raise RuntimeError("운영 모드에는 HTTPS 주소와 16자 이상 관리자 암호가 필요합니다.")
days=30 if live else 1
os.umask(0o077)
root=Path(os.getenv("MJ_DATA",base/"private"))/("live" if live else "demo")
root.mkdir(parents=True,exist_ok=True)
app=Flask(__name__,static_folder=None,template_folder="site")
app.config.update(SECRET_KEY=secrets.token_hex(32),MAX_CONTENT_LENGTH=21*1024**2,MAX_FORM_PARTS=24,
    SESSION_COOKIE_SECURE=live,SESSION_COOKIE_SAMESITE="Strict",PERMANENT_SESSION_LIFETIME=timedelta(minutes=30))
def db():
    if 'db' not in g:
        g.db=sqlite3.connect(root/"quotes.db",timeout=8)
        g.db.row_factory=sqlite3.Row
        g.db.execute("PRAGMA foreign_keys=ON")
        g.db.execute("PRAGMA secure_delete=ON")
    return g.db
@app.teardown_appcontext
def close_db(exc):
    if 'db' in g:g.db.close()
with app.app_context():
    db().executescript("""
    CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, created INTEGER, source TEXT, phone TEXT, service TEXT, material TEXT, qty TEXT, spec TEXT, status TEXT, amount INTEGER);
    CREATE TABLE IF NOT EXISTS files(id INTEGER PRIMARY KEY, ref TEXT REFERENCES orders ON DELETE CASCADE, name TEXT, data BLOB);
    CREATE TABLE IF NOT EXISTS history(ref TEXT REFERENCES orders ON DELETE CASCADE, stamp INTEGER, status TEXT);
    CREATE TABLE IF NOT EXISTS counts(day TEXT, source TEXT, event TEXT,n INTEGER, PRIMARY KEY(day,source,event));
    """)
def clean():
    with app.app_context(),db():
        db().execute("DELETE FROM orders WHERE created<=?",(time.time()-86400*days,))
def expire():
    while True:
        clean()
        time.sleep(1800)
@app.template_filter('kst')
def kst(stamp):
    return datetime.fromtimestamp(stamp,timezone(timedelta(hours=9))).strftime('%Y-%m-%d %H:%M')
@app.after_request
def headers(r):
    r.headers['X-Content-Type-Options']='nosniff'
    r.headers['X-Frame-Options']='DENY'
    r.headers['Referrer-Policy']='strict-origin-when-cross-origin'
    if request.path.startswith(('/admin','/quotes')):r.headers['Cache-Control']='no-store'
    if not live or request.path.startswith('/admin'):r.headers['X-Robots-Tag']='noindex'
    return r
@app.errorhandler(413)
def large(e):
    return {'error':'첨부 파일 합계는 20MB까지 가능합니다.'},413
pages={
 'cutting':('판재 절단','철판이나 스테인리스 판재를 직선으로 잘라 필요한 규격을 만드는 공정입니다. 같은 판에서 여러 크기를 재단할 때는 규격별 수량을 구분해 주세요.','재질, 두께, 가로 × 세로, 수량','폭과 길이의 순서가 바뀌면 안 되는 무늬판은 결 방향을 표시해 주세요.',1,'18'),
 'bending':('금속 절곡','금형으로 판재를 눌러 ㄱ자나 ㄷ자 단면을 만듭니다. 접은 뒤 다른 부품과 맞닿는 면에 따라 기준 치수가 달라집니다.','단면 치수, 절곡 방향과 각도, 길이','ㄷ자 채널은 안쪽 폭과 바깥쪽 폭 중 어느 쪽을 기준으로 할지 명시해 주세요.',2,'10'),
 'laser-cutting':('레이저 가공','외곽선에 곡선이 있거나 내부에 구멍과 홈이 필요한 형상을 가공합니다. 평면 도면과 완성품의 용도를 함께 확인합니다.','판 두께, 외곽 치수, 구멍 위치와 지름','구멍 중심의 위치는 기준 모서리에서부터 표시해 주세요. 도면 파일의 단위와 수량도 필요합니다.',3,'laser'),
 'v-cutting':('V컷팅','판재를 접을 선에 V자 홈을 내어 모서리의 굽힘 반경을 줄이는 공정입니다. 인테리어 코너의 외관과 마감 방향이 중요할 때 검토합니다.','겉면, 홈 위치, 접는 방향','보이는 면과 접은 후 필요한 모서리 형태를 표시해 주세요. 재질과 용도에 따라 적용 여부를 확인합니다.',4,'13'),
 'interior-metal':('인테리어 금속 제작','벽면 모서리, 문틀 주변, 마감재가 만나는 부분에 사용할 금속 부재를 상담합니다. 현장 치수와 표면의 결 방향을 같이 확인합니다.','현장 사진, 노출 면, 마감 방식','설치할 위치의 정면과 단면 사진을 보내 주세요. 벽 두께나 마감 여유가 달라지는 지점도 알려 주세요.',0,'10'),
 'custom-metal':('금속 주문 제작','여러 공정이 필요한 주문은 사용 목적과 설치 공간을 기준으로 검토합니다. 도면이 없으면 손으로 그린 그림으로도 상담을 시작할 수 있습니다.','사용 목적, 스케치, 수량과 희망일','기존 부품을 다시 만드는 경우 길이를 알 수 있는 자와 함께 사진을 찍어 주세요. 맞물릴 부품의 치수도 필요합니다.',5,'07')}
@app.get('/assets/<name>')
def assets(name):
    return send_from_directory(base/'site/assets',name,max_age=86400)
@app.get('/<name>')
@app.get('/',defaults={'name':''})
def home(name):
    if name=='favicon.ico':return redirect('/assets/mark.svg')
    if name in ['style.css','main.js','motion.js','letters.js','quote.js']:
        return send_from_directory(base/'site',name)
    url=origin or request.url_root.rstrip('/')
    if name=='robots.txt':
        return ('User-agent: *\nDisallow: /admin\nSitemap: '+url+'/sitemap.xml' if live else 'User-agent: *\nDisallow: /'),200,{'Content-Type':'text/plain'}
    if name=='sitemap.xml':
        links=''.join('<url><loc>'+url+'/'+s+'</loc></url>' for s in ['',*pages])
        return '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+links+'</urlset>',200,{'Content-Type':'application/xml'}
    if name and name not in pages:abort(404)
    item=pages.get(name)
    title=('경기 광주 '+item[0]+' | 명진금속') if item else '명진금속 | 경기 광주 절단·절곡·레이저 가공·V컷팅'
    return render_template('page.html' if item else 'index.html',pages=pages,item=item,title=title,url=url,slug=name,demo=not live,days=days)

def channel(s):
    return s if s in ('naver','google','instagram','kakao') else '기타'
def count(src,event):
    db().execute('INSERT INTO counts VALUES(?,?,?,1) ON CONFLICT(day,source,event) DO UPDATE SET n=n+1',(kst(time.time())[:10],src,event))
@app.before_request
def limit():
    if request.method=='POST':
        if request.headers.get('Sec-Fetch-Site','same-origin') not in ('same-origin','none'):abort(403)
        if request.path in ('/quotes','/event') and request.headers.get('X-MJ')!='1':abort(403)
        now=int(time.time()/60)
        key=(request.remote_addr,request.path.split('/')[1],now)
        with lock:
            if now!=limit.minute:
                limit.minute=now
                attempts.clear()
            attempts[key]+=1
            if attempts[key]>(90 if key[1]=='event' else 12):return {'error':'잠시 후 다시 시도해 주세요.'},429
attempts=Counter()
lock=threading.Lock()
limit.minute=0
@app.post('/event')
def event():
    data=request.get_json()
    if not isinstance(data,dict) or data.get('event') not in ('방문','전화 클릭','견적 시작'):abort(400)
    with db():count(channel(data.get('source')),data['event'])
    return '',204
def valid(name,data):
    ext=Path(name).suffix.lower()
    if ext=='.dxf':
        return data.startswith(b'AutoCAD Binary DXF') or bool(re.search(rb'0\s+SECTION\s+2\s+',data[:2048]))
    return ext in ('.jpg','.jpeg','.png','.pdf','.dwg') and data.startswith({
        '.jpg':b'\xff\xd8\xff','.jpeg':b'\xff\xd8\xff','.png':b'\x89PNG\r\n\x1a\n','.pdf':b'%PDF-', '.dwg':b'AC10'}[ext])
@app.post('/quotes')
def submit():
    if request.content_length and request.content_length>21*1024**2:abort(413)
    f=request.form
    phone=re.sub('[- ]','',f.get('phone',''))
    service=list(dict.fromkeys(f.getlist('service')))
    spec=f.get('spec','').strip()
    qty=f.get('qty','')
    if not (f.get('agree')=='on' and re.fullmatch('0[0-9]{8,10}',phone) and 0<len(spec)<=500 and len(f.get('material',''))<=60
        and service and set(service)<=set(['상담 필요','절단','절곡','레이저 가공','V컷팅','복합 가공'])
        and (not qty or (re.fullmatch('[0-9]{1,7}',qty) and 0<int(qty)<=1000000))):
        return {'error':'연락처, 수량, 제작 내용 및 동의를 확인해 주세요.'},400
    attachments=[]
    total=0
    for file in request.files.getlist('files'):
        if not file.filename:continue
        data=file.read()
        total+=len(data)
        name=Path(file.filename.replace('\\','/')).name
        if len(name)>180 or len(attachments)>=3 or total>20*1024**2 or not valid(name,data):
            return {'error':'첨부 형식과 용량을 확인해 주세요. 최대 3개, 합계 20MB입니다.'},400
        attachments.append((name,data))
    ref=secrets.token_hex(6).upper()
    src=channel(f.get('source'))
    with db():
        db().execute("INSERT INTO orders VALUES(?,?,?,?,?,?,?,?,?,?)",(ref,int(time.time()),src,phone,', '.join(service),f.get('material',''),qty,spec,'신규',0))
        db().executemany("INSERT INTO files(ref,name,data) VALUES(?,?,?)",[(ref,n,d) for n,d in attachments])
        count(src,'접수')
        if attachments:count(src,'도면·사진 포함')
    return {'id':ref,'demo':not live},201

states=['신규','상담 중','견적 발송','계약','종료']
@app.route('/admin',methods=['GET','POST'])
def admin():
    if not password:abort(404)
    session.setdefault('csrf',secrets.token_urlsafe())
    error=''
    if request.method=='POST':
        if request.form.get('csrf')!=session['csrf']:abort(403)
        if 'logout' in request.form:
            session.clear()
            return redirect('/admin')
        if not session.get('admin'):
            if hmac.compare_digest(request.form.get('password','').encode(),password.encode()):
                session.clear()
                session.permanent=True
                session['admin']=True
                return redirect('/admin')
            error='암호를 확인해 주세요.'
        else:
            ref=request.form.get('ref')
            status=request.form.get('status')
            amount=request.form.get('amount') or '0'
            if status not in states or not re.fullmatch('[0-9]{1,13}',amount):abort(400)
            with db():
                if not db().execute('UPDATE orders SET status=?,amount=? WHERE id=?',(status,int(amount),ref)).rowcount:abort(404)
                db().execute('INSERT INTO history VALUES(?,?,?)',(ref,time.time(),status))
            return redirect('/admin')
    if not session.get('admin'):return render_template('admin.html',error=error)
    orders=list(db().execute('SELECT * FROM orders ORDER BY created DESC,rowid DESC'))
    metrics={}
    for r in db().execute('SELECT source,event,SUM(n) n FROM counts GROUP BY source,event'):
        metrics.setdefault(r['source'],{})[r['event']]=r['n']
    # Distinguish retained order conversions from all-time view and click counts.
    for o in orders:
        m=metrics.setdefault(o['source'],{})
        m['보관']=m.get('보관',0)+1
        m=metrics.setdefault(o['source'],{})
        if o['status']=='계약':
            m['계약']=m.get('계약',0)+1
            m['금액']=m.get('금액',0)+o['amount']
    month=kst(time.time())[:7]
    current=db().execute("SELECT COALESCE(SUM(n),0) FROM counts WHERE event='접수' AND day LIKE ?",(month+'%',)).fetchone()[0]
    return render_template('admin.html',month=month,current=current,orders=orders,states=states,metrics=metrics,db=db(),days=days)
@app.get('/admin/file/<int:key>')
def download(key):
    if not session.get('admin'):abort(403)
    row=db().execute('SELECT * FROM files WHERE id=?',(key,)).fetchone()
    if not row:abort(404)
    return send_file(io.BytesIO(row['data']),download_name=row['name'],as_attachment=True,mimetype='application/octet-stream')
@app.get('/admin/latest')
def latest():
    if not session.get('admin'):abort(403)
    row=db().execute('SELECT id FROM orders ORDER BY created DESC,rowid DESC LIMIT 1').fetchone()
    return {'id':row[0] if row else ''}
if __name__=='__main__':
    threading.Thread(target=expire,daemon=True).start()
    serve(app,host='0.0.0.0',port=int(os.getenv('PORT',3000)),max_request_body_size=23*1024**2)

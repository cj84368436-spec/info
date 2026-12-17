"""Offline verification using isolated storage. No messages are sent."""
import os,tempfile,io,re,unittest,time
sandbox=tempfile.TemporaryDirectory()
os.environ.update(MJ_DATA=sandbox.name,MJ_ADMIN_PASSWORD='test-only-private',MJ_LIVE='0')
from app import app,db,clean,pages
class Check(unittest.TestCase):
 def setUp(self):
    self.c=app.test_client()
 def submit(self,filename='예시.dxf',data=b'0\nSECTION\n2\nHEADER\n'):
    with self.c.post('/quotes',headers={'X-MJ':'1'},data={'phone':'01000000000','spec':'시험','service':['절단','절곡'],'agree':'on','files':(io.BytesIO(data),filename)}) as response:
        response.get_data()
        response.request.environ["wsgi.input"].close()
        return response
 def test_pages(self):
    for name in ['',*pages,'sitemap.xml','robots.txt']:
        self.assertEqual(self.c.get('/'+name).status_code,200)
 def test_attachment(self):
    self.assertEqual(self.submit('file.pdf',b'wrong').status_code,400)
    self.assertEqual(self.submit('file.exe',b'abc').status_code,400)
    self.assertEqual(self.submit('file.pdf',b'%PDF-'+b'0'*(20*1024**2)).status_code,400)
    r=self.submit()
    self.assertEqual(r.status_code,201)
    with app.app_context():
        key=db().execute('SELECT id FROM files WHERE ref=?',(r.json['id'],)).fetchone()[0]
    path='/admin/file/'+str(key)
    self.assertEqual(self.c.get(path).status_code,403)
    self.c.get('/admin')
    with self.c.session_transaction() as s: token=s['csrf']
    self.c.post('/admin',data={'csrf':token,'password':'test-only-private'})
    self.assertIn(r.json['id'],self.c.get('/admin').text)
    self.assertTrue(self.c.get(path).data.startswith(b'0\nSECTION'))
    with app.app_context(),db():
        db().execute('UPDATE orders SET created=?',(int(time.time())-90000,))
    clean()
    self.assertEqual(self.c.get(path).status_code,404)
def tearDownModule():sandbox.cleanup()
if __name__=='__main__':unittest.main()

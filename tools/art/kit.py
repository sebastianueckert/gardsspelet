from sprites import *
RNG=np.random.default_rng
def vn(w,h,s,seed,oct=2):
    r=RNG(seed);o=np.zeros((h,w));a=1
    for k in range(oct):
        q=max(2,s/2**k);g=r.random((int(h/q)+3,int(w/q)+3)).astype(np.float32);im=Image.fromarray(g).resize((int((g.shape[1])*q),int((g.shape[0])*q)),Image.BICUBIC);o+=a*(np.asarray(im)[:h,:w]-.5);a*=.5
    return o*2
def tone(R,t):R=np.asarray(R);return R[np.clip(np.rint(t),0,len(R)-1).astype(int)]
def bay(h,w):return np.tile(BAY,(h//4+1,w//4+1))[:h,:w]
def grid(w,h):return np.mgrid[0:h,0:w]
FALU=ramp('#4a1620','#6e2024','#8f2f29','#a83e30','#bf5640','#d4775a');WHT=ramp('#7d7d92','#b4b6c0','#dcdcda','#f3f0e6','#fffdf4')
TILE=ramp('#5a2425','#83362c','#a94c35','#c66542','#dd8658','#eeab78');TILE2=ramp('#3b2a33','#574043','#715650','#8c6e60','#a88a74','#c3a88c')
THATCH=ramp('#4d3a34','#6f5844','#927856','#b1986c','#cbb586','#e2d2a6');LOG=ramp('#23181f','#3a2628','#543732','#6f4b3c','#8b6349','#a8805d');GREYL=ramp('#2c2a35','#454149','#625b5e','#807673','#9f938a','#bdb1a3')
TIMB=ramp('#2a2028','#40302f','#5a433a','#745a49');STONE=ramp('#4a4a58','#6c6c76','#8f8d90','#aeaaa6','#cbc6bc','#e4dfd2');GLASS=ramp('#2a4258','#3f6580','#6c9bb0','#a9cdd4','#dcf0ee')
WARMG=ramp('#a8562a','#e08a34','#ffbe58','#ffe08e','#fff4c8')
def planks(w,h,R=FALU,p=6,seed=0,shade=7):
    Y,X=grid(w,h);r=RNG(seed);j=r.normal(0,.35,w//p+2);u=X%p;t=2.7+j[X//p]+.35*vn(w,h,5,seed+1)+.3*np.sin(Y*.5+(X//p)*3)*(r.random((h,w))<.25)
    t=t+(u==1)*.7-(u==0)*1.7-(u==p-1)*.35;t=t-np.clip(1-Y/shade,0,1)*1.6+bay(h,w)*.5;t[h-3:]-=.6;return tone(R,t)
def logs(w,h,R=LOG,p=7,seed=0):
    Y,X=grid(w,h);v=Y%p;r=RNG(seed);j=r.normal(0,.3,h//p+2);t=2.6+j[Y//p]+np.array([1.3,1.1,.6,.1,-.4,-1,-2.2,-2,-2])[v]+.5*np.sin(X*.13+(Y//p)*2+np.sin(X*.05)*2)*(v<5)*.6+bay(h,w)*.6-np.clip(1-Y/8,0,1)*1.3
    o=tone(R,t)
    for _ in range(w*h//420):x,y=r.integers(3,max(4,w-4)),r.integers(0,max(1,h//p))*p+2;o[y:y+2,x:x+3]=R[1]
    return o
def plaster(w,h,seed=0,R=WHT):
    Y,X=grid(w,h);return tone(R,3.35+.5*vn(w,h,14,seed)-np.clip(1-Y/7,0,1)*1.7-(Y>h-5)*.6+bay(h,w)*.45)
def pantile(w,h,R=TILE,seed=0,rh=6,cw=5):
    Y,X=grid(w,h);r=RNG(seed);row=Y//rh;c=X//cw;j=r.normal(0,.42,(h//rh+2,w//cw+2));u=X%cw;v=Y%rh
    t=2.6+j[row,c]+np.array([.9,.8,.2,-.5,-1.3,0])[u]+np.array([-.9,.1,.3,.35,.4,.9,.9])[v]+.55*vn(w,h,30,seed+3)+bay(h,w)*.35;o=tone(R,t);mo=vn(w,h,16,seed+9)>.72;o[mo&(v==0)]=H('#7d8a4c');return o
def thatch(w,h,seed=0,R=THATCH):
    Y,X=grid(w,h);r=RNG(seed);s=np.repeat(r.normal(0,.55,(h//5+2,w)),5,0)[:h];t=2.9+s+.7*vn(w,h,26,seed)+np.where(Y%13==0,-.8,0)+np.where(Y%13==1,.4,0)-(Y>h-4)*1.1+bay(h,w)*.5-(Y/h)*.5;o=tone(R,t);m=vn(w,h,11,seed+4)>.68;o[m]=o[m]*.72+H('#7c8c4a')*.28;return o
def turf(w,h,seed=0,G=None,fl=('#f6f0dc','#f2c94c','#e98aa0')):
    G=ramp('#2b4a3a','#3d683f','#568848','#76a552','#9cc163') if G is None else G;Y,X=grid(w,h);r=RNG(seed);t=2.2+vn(w,h,9,seed)*1.1+bay(h,w)+(r.random((h,w))-.5)*1.5-(Y>h-4)*1;o=tone(G,t)
    for _ in range(w*h//70):x,y=r.integers(1,w-1),r.integers(1,h-2);o[y,x]=H(fl[r.integers(len(fl))])
    return o
class Cv:
    def __init__(s,w,h):s.a=np.zeros((h,w,4),np.float32);s.w,s.h=w,h;s.glow=[]
    def t(s,x,y,tex,mask=None):
        h,w=tex.shape[:2];x0,y0=max(0,x),max(0,y);x1,y1=min(s.w,x+w),min(s.h,y+h)
        if x1<=x0 or y1<=y0:return s
        q=tex[y0-y:y1-y,x0-x:x1-x];m=np.ones(q.shape[:2],bool) if mask is None else mask[y0-y:y1-y,x0-x:x1-x];s.a[y0:y1,x0:x1,:3][m]=q[m][...,:3];s.a[y0:y1,x0:x1,3][m]=255;return s
    def r(s,x,y,w,h,c):
        c=H(c) if isinstance(c,str) else c;x,y=int(x),int(y);s.a[max(0,y):max(0,y+h),max(0,x):max(0,x+w),:3]=c;s.a[max(0,y):max(0,y+h),max(0,x):max(0,x+w),3]=255;return s
    def l(s,x0,y0,x1,y1,c,w=1,hh=1):
        n=int(max(abs(x1-x0),abs(y1-y0)))+1
        for i in range(n+1):s.r(round(x0+(x1-x0)*i/n),round(y0+(y1-y0)*i/n),w,hh,c)
        return s
    def im(s,line='#2a1c26'):
        a=np.zeros((s.h+2,s.w+2,4),np.float32);a[1:-1,1:-1]=s.a;al=a[...,3]>0
        if line:
            e=np.zeros_like(al)
            for ax,sh in((0,1),(0,-1),(1,1),(1,-1)):e|=np.roll(al,sh,ax)
            e&=~al;a[e,:3]=H(line);a[e,3]=255
        return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
def window(s,x,y,w=15,h=17,warm=0,box=0,trim=None,cur=1,shut=None,rows=2):
    T=trim if trim is not None else WHT;R=WARMG if warm else GLASS
    s.r(x-1,y-1,w+3,h+3,np.asarray(s.a[min(s.h-1,y+h//2),max(0,x-3),:3])*.55);s.r(x,y,w,h,T[3]);s.r(x,y,w,1,T[4]);s.r(x,y+h-1,w,1,T[1]);s.r(x-1,y+h,w+2,1,T[4]);s.r(x-1,y+h+1,w+2,1,T[1])
    gw,gh=w-4,h-4;Y,X=grid(gw,gh);t=(2.6-Y/gh*1.6+(((X-Y)%11)<3)*1.0) if not warm else 2.9-np.hypot(X-gw/2,Y-gh*.6)/gw*1.9;s.t(x+2,y+2,tone(R,t+bay(gh,gw)*.4))
    if cur:
        for i in range(gh//2+2):q=max(0,int((gh//2+2-i)*.35));s.r(x+2,y+2+i,q,1,T[4] if not warm else '#fff0c0');s.r(x+w-2-q,y+2+i,q,1,T[3] if not warm else '#ffe09a')
    s.r(x+w//2,y+2,1,gh,T[3]);[s.r(x+2,y+2+gh*k//rows,gw,1,T[3]) for k in range(1,rows)]
    if shut:
        for xx in(x-6,x+w+1):s.r(xx,y,5,h,shut);[s.r(xx+1,y+2+i,3,1,H(shut)*.75) for i in range(0,h-3,2)]
    if box:
        r=RNG(x*7+y);s.r(x-1,y+h+1,w+2,4,'#6d4836');s.r(x-1,y+h+1,w+2,1,'#94684a')
        for i in range(w+2):
            for j in range(r.integers(2,5)):s.r(x-1+i,y+h+1-j,1,1,['#4e8a48','#d8434a','#f0707a','#3a6a42','#e65058'][r.integers(5)])
    if warm:s.glow.append((x+w/2,y+h/2,46))
    return s
def door(s,x,y,w=15,h=30,c='#3f6b62',trim=None,top=1):
    T=trim if trim is not None else WHT;C=H(c);s.r(x-2,y-2,w+4,h+2,T[3]);s.r(x-2,y-2,w+4,1,T[4]);s.r(x+w+1,y-1,1,h+1,T[1]);s.r(x,y,w,h,C);s.r(x,y,1,h,C*1.25);s.r(x+w//2,y,1,h,C*.6)
    for k in range(3):
        for xx in(x+2,x+w//2+2):s.r(xx,y+2+k*(h-2)//3,w//2-3,(h-2)//3-3,C*.72);s.r(xx,y+2+k*(h-2)//3+(h-2)//3-4,w//2-3,1,C*1.3)
    if top:s.r(x+2,y+2,w//2-3,(h-2)//3-3,GLASS[2]);s.r(x+w//2+2,y+2,w//2-3,(h-2)//3-3,GLASS[3])
    s.r(x+w-3,y+h//2,1,2,'#f0c860');s.r(x-4,y+h,w+8,3,STONE[4]);s.r(x-4,y+h+2,w+8,1,STONE[1]);return s
def lace(s,x,y,w,T=WHT):
    s.r(x,y,w,2,T[3]);s.r(x,y,w,1,T[4])
    for i in range(0,w,4):s.r(x+i,y+2,3,1,T[3]);s.r(x+i+1,y+3,1,1,T[2])
def wallroof(W,hw,hr,wall,roof,ov=5,seed=0,trim=WHT,ridge=None,corner=1,base=1,chim=None,vind=1,top=14):
    """long side house: ridge left-right"""
    w=W+2*ov;s=Cv(w,top+hr+hw);yw=top+hr;s.t(ov,yw,wall(W,hw));
    s.a[yw:yw+6,ov:ov+W,:3]*=np.linspace(.5,1,6)[:,None,None]
    if corner:
        for x in(ov,ov+W-5):s.r(x,yw,5,hw,trim[3]);s.r(x,yw,1,hw,trim[4]);s.r(x+4,yw,1,hw,trim[1]);s.r(x,yw,5,3,trim[1])
    if base:
        r=RNG(seed);x=ov
        while x<ov+W:q=int(r.integers(5,11));q=min(q,ov+W-x);c=STONE[r.integers(2,5)];s.r(x,yw+hw-4,q,4,c);s.r(x,yw+hw-4,q,1,np.minimum(255,c*1.15));s.r(x+q-1,yw+hw-4,1,4,STONE[0]);x+=q
    s.t(0,top,roof(w,hr))
    for i in range(hr):s.a[top+i,:,:3]*=1.09-.17*i/hr
    if vind:
        for x in(0,w-3):s.r(x,top,3,hr+1,trim[3]);s.r(x,top,1,hr+1,trim[4]);s.r(x+2,top,1,hr+1,trim[1])
    s.r(0,top+hr-1,w,2,trim[3] if vind else '#3a2a28');s.r(0,top+hr+1,w,1,'#2a1c26')
    if ridge is not None:s.r(0,top-1,w,3,ridge[2]);s.r(0,top-1,w,1,ridge[4]);[s.r(x,top-1,1,3,ridge[0]) for x in range(5,w,7)]
    if chim:
        for cx in chim:
            r=RNG(cx);s.r(cx,top-13,12,24,'#9a4a3c')
            for y in range(0,24,3):
                s.r(cx,top-13+y,12,1,'#7a3830')
                for x in range((y//3%2)*3,12,6):s.r(cx+x,top-13+y,1,3,'#7a3830')
            s.r(cx,top-13,2,24,'#b86450');s.r(cx+10,top-13,2,24,'#6a2f2c');s.r(cx-1,top-14,14,3,'#e9e2d2');s.r(cx-1,top-12,14,1,'#a39c92');s.r(cx-1,top+10,14,2,'#3a2a30')
    s.yw=yw;s.ov=ov;return s
def gable(W,hw,hg,D,wall,roof,ov=5,trim=WHT,seed=0,base=1,corner=1,vind=1):
    """gable faces the viewer, roof runs back (up)"""
    w=W+2*ov;Hh=hw+hg+D;s=Cv(w,Hh+3);cx=w/2;R=roof(Hh+w,w)
    Y,X=grid(w,Hh+3);d=np.abs(X+.5-cx);slope=hg/(W/2);yr=D+d*slope # roof edge line front
    m=(Y>=yr-D)&(Y<yr+1);
    tx=np.clip((d*np.hypot(1,slope)*1.0).astype(int),0,w-1);ty=np.clip((Y-yr+D).astype(int),0,Hh+w-1);col=R[tx,ty] ;sh=np.where(X<cx,1.1,.78)[...,None];s.a[...,:3]=np.where(m[...,None],col*sh,s.a[...,:3]);s.a[...,3]=np.where(m,255,0)
    wl=wall(W,hw+hg);wm=np.zeros((Hh+3,w),bool);wm[(Y>=yr+1)&(X>=ov)&(X<ov+W)&(Y<Hh)]=1;full=np.zeros((Hh+3,w,3));full[D:D+hw+hg,ov:ov+W]=wl;s.a[wm,:3]=full[wm];s.a[wm,3]=255
    e=(Y>=yr+1)&(Y<yr+6)&wm;s.a[e,:3]*=.62
    if vind:e=(Y>=yr-3)&(Y<yr+2);s.a[e,:3]=trim[3];s.a[e,3]=255;e=(Y>=yr-3)&(Y<yr-2);s.a[e,:3]=trim[4];e=(Y>=yr+1)&(Y<yr+2);s.a[e,:3]=trim[1]
    e=(d<1.5)&(Y<D-2)&m;s.a[e,:3]=R[0,0]*1.25
    if corner:
        for x in(ov,ov+W-5):s.r(x,D+hg+3,5,hw-3,trim[3]);s.r(x,D+hg+3,1,hw-3,trim[4]);s.r(x+4,D+hg+3,1,hw-3,trim[1])
    if base:
        r=RNG(seed);x=ov
        while x<ov+W:q=min(int(r.integers(5,11)),ov+W-x);s.r(x,Hh-4,q,4,STONE[r.integers(2,5)]);s.r(x+q-1,Hh-4,1,4,STONE[0]);x+=q
    s.a=s.a[:Hh];s.h=Hh;s.yw=D+hg;s.ov=ov;s.D=D;return s
def spruce(h,seed=0,R=None,snow=0):
    R=ramp('#142c36','#1d4242','#2c5b4a','#447a52','#74a05c') if R is None else R;r=RNG(seed);w=int(h*.52)|1;s=Cv(w+4,h+2);cx=(w+4)//2;s.r(cx-2,h-6,4,8,WOOD[1]);s.r(cx-2,h-6,1,8,WOOD[3]);n=max(5,h//9)
    for k in range(n):
        y0=h*.96*(1-(k+1)/n)-1 if k<n-1 else 0;W=(w/2)*(1-(k/n))**.86+1;th=h/n*1.75
        for y in range(int(y0),int(min(h-3,y0+th))):
            f=max(0.,(y-y0)/th);hwd=W*f**.8
            for x in range(int(-hwd-1),int(hwd+2)):
                edge=hwd-abs(x)+r.uniform(-1.3,1.1)
                if edge<0:continue
                t=2.0-x/(W+1)*1.15+(f<.35)*-.9+(f>.78)*.7*(1 if x<W*.3 else .3)+r.normal(0,.5);X=cx+x
                if 0<=X<w+4 and 0<=y<h:s.a[y,X,:3]=R[int(np.clip(round(t),0,4))];s.a[y,X,3]=255
    return s.im('#0f1f28')
def birch(h,seed=0,R=None):
    R=ramp('#2f5b3c','#477d42','#69a04c','#96c05c','#c6dc82') if R is None else R;r=RNG(seed);w=int(h*.7);s=Cv(w,h);cx=w//2;lean=r.uniform(-3,3)
    def trunk(x0,y0,x1,y1,a,b):
        n=int(abs(y1-y0))+1
        for i in range(n):
            t=i/n;q=max(1,round(a+(b-a)*t));x=round(x0+(x1-x0)*t-q/2);y=round(y0+(y1-y0)*t);s.r(x,y,q,1,'#f4efe6');s.r(x+q-1,y,1,1,'#b9b3b8')
            if r.random()<.3:s.r(x+(0 if r.random()<.6 else q//2),y,max(1,q//2),1,'#3a3038')
    trunk(cx,h-1,cx+lean,h*.12,max(3,h/20),1)
    for k in(-1,1):trunk(cx+lean*.35,h*.55,cx+k*w*.27,h*.24,2,1)
    base=s.a.copy();r2=RNG(seed+5)
    for i in range(int(h*2.3)):
        a=r2.uniform(0,6.283);u=np.sqrt(r2.random());X=cx+lean*.6+np.cos(a)*u*w*.42;Yy=h*.36+np.sin(a)*u*h*.33
        if r2.random()<.1:continue
        L=r2.integers(4,10) if Yy>h*.3 else r2.integers(3,6);lt=2.2-(X-cx)/(w*.5)*.85-(Yy-h*.36)/(h*.33)*.95+r2.normal(0,.6)
        for j in range(L):
            q=2 if j<L*.6 else 1;c=R[int(np.clip(round(lt-j*.13+r2.normal(0,.35)),0,4))];s.r(int(X+(j%3==1)),int(Yy+j),q+(j<3),1,c)
    return s.im('#213f34')
def willow(h=58,seed=0,R=None):
    """pollard: thick short trunk with a knobbly head and upright spring shoots"""
    R=ramp('#4d6a42','#6f8f48','#97b255','#c2cf6c','#e6e69c') if R is None else R;r=RNG(seed);w=int(h*.86);s=Cv(w,h);cx=w//2;tk=int(h*.4)
    for i in range(150):
        u=r.normal(0,.42);u=np.clip(u,-1,1);L=h*.56*(1-.38*u*u)*r.uniform(.6,1);lt=2.4-u*1.3+r.normal(0,.6)
        for j in range(int(L)):
            q=j/L;x=cx+u*(4+w*.40*np.sin(q*1.6));y=h-tk+3-j+(abs(u)*q)**2*9;s.r(int(x+(j%5==0)),int(y),1,1,R[int(np.clip(round(lt-.9+q*1.7+r.normal(0,.35)),0,4))])
    for y in range(h-tk,h):
        q=6+(h-y<4)*2+(y-(h-tk)<6)*5;s.r(cx-q//2,y,q,1,WOOD[2]);s.r(cx-q//2,y,2,1,WOOD[4]);s.r(cx+q//2-1,y,1,1,WOOD[0])
        if y%4==0:s.r(cx-1,y,3,1,WOOD[1])
    return s.im('#33472f')
def hive(c='#f3efe4'):
    s=Cv(22,27);p=planks(16,15,WHT if c is None else ramp('#5b7f9c','#8fb0c4','#c4d8de','#e6eeea','#fbfaf2'),4,2,3);s.t(3,8,p);s.r(3,15,16,1,'#8fb0c4');s.r(1,5,20,3,TILE[3]);s.r(1,5,20,1,TILE[5]);s.r(3,3,16,2,TILE[2]);s.r(7,19,8,2,'#2a2028');s.r(6,21,10,1,WOOD[4]);s.r(4,23,2,4,WOOD[2]);s.r(16,23,2,4,WOOD[2]);return s.im()
def polefence(w,h=20,seed=0,c=GREYL):
    r=RNG(seed);s=Cv(w,h)
    for x in range(-14,w,5):
        x1=x+17;s.l(x,h-3,x1,5+r.integers(-1,2),c[1],1,3);s.l(x,h-4,x1,4+r.integers(-1,1),c[3+r.integers(2)],1,2)
    for x in range(3,w,23):
        for k in(0,4):q=r.integers(0,3);s.r(x+k,q,2,h-q,c[2]);s.r(x+k,q,1,h-q,c[5])
        s.r(x-1,7,8,2,'#a07a4c');s.r(x-1,13,8,2,'#a07a4c')
    s.a[:, w:]=0;return s.im('#2a2530')
def polefence_v(L,seed=0,c=GREYL):
    r=RNG(seed);s=Cv(9,L+14)
    for y in range(0,L,4):s.r(3+r.integers(0,2),y+3,2,9,c[2]);s.r(3+r.integers(0,2),y+3,1,8,c[4])
    for y in range(0,L,22):s.r(1,y,2,15,c[2]);s.r(1,y,1,15,c[5]);s.r(6,y+1,2,14,c[2]);s.r(6,y+1,1,14,c[4]);s.r(1,y+7,7,2,'#a07a4c')
    return s.im('#2a2530')
def stonewall(w,h=13,seed=0,moss=1):
    s=Sp(w,h);r=RNG(seed)
    for row in range(2):
        x=r.uniform(0,3)
        while x<w:q=r.uniform(3,6);s.e(x+q,h-3.4-row*5,row*1.,q,3.8,3,STONE,lift=r.uniform(-.1,.12));x+=q*1.7
    im=np.array(s.out(inner=.4))
    if moss:
        for _ in range(w//2):x,y=r.integers(1,w),r.integers(1,h);im[y,x,:3]=np.where(im[y,x,3]>0,H(['#7d9a4c','#5f7f45'][r.integers(2)]),im[y,x,:3])
    return Image.fromarray(im)
def picket(w,h=16):
    s=Cv(w,h);s.r(0,5,w,2,WHT[2]);s.r(0,11,w,2,WHT[2])
    for x in range(0,w-2,5):s.r(x,2,3,h-2,WHT[3]);s.r(x+1,0,1,2,WHT[4]);s.r(x,2,1,h-2,WHT[4]);s.r(x+2,2,1,h-2,WHT[1])
    return s.im('#5f6276')
class Scene:
    def __init__(s,G,seed,W=640,Hh=400):
        s.W,s.H=W,Hh;s.r=RNG(seed);s.G=np.asarray(G);s.items=[];s.glow=[];n=vn(W,Hh,70,seed,3);s.n=n;s.f=tone(s.G,2.15+n*1.15+bay(Hh,W)*.75).astype(np.float32);s.kind=np.zeros((Hh,W),int);s.Y,s.X=np.mgrid[0:Hh,0:W];s.seed=seed;s.tufts(9000)
    def dot(s,x,y,c,k=0):
        x,y=int(x),int(y)
        if 0<=x<s.W and 0<=y<s.H and s.kind[y,x]==k:s.f[y,x]=H(c) if isinstance(c,str) else c
    def tufts(s,n):
        for x,y,q in zip(s.r.integers(0,s.W,n),s.r.integers(0,s.H,n),s.r.random(n)):
            t=np.clip(2+s.n[y,x]*1.1,0,4);a=s.G[int(max(0,round(t-1.2)))];b=s.G[int(min(4,round(t+1.1)))]
            if q<.6:s.dot(x,y,a);s.dot(x+1,y-1,b);s.dot(x+1,y,a);s.dot(x+2,y,a)
            else:s.dot(x,y,a);s.dot(x-1,y-1,a);s.dot(x+1,y-1,a);s.dot(x-1,y-2,b);s.dot(x+1,y-2,b);s.dot(x,y-1,b)
    def meadow(s,x0,y0,x1,y1,pal,dens=.05,th=-.1,seed=0,tall=1):
        m=vn(s.W,s.H,34,seed+77,2);r=RNG(seed);p2=vn(s.W,s.H,22,seed+5,1);n=int((x1-x0)*(y1-y0)*dens)
        P=sorted(zip(r.integers(y0,y1,n),r.integers(x0,x1,n)))
        for y,x in P:
            if not(0<=x<s.W and 0<=y<s.H) or m[y,x]<th or s.kind[y,x]:continue
            i=int(np.clip((p2[y,x]*.9+.5)*len(pal)+r.normal(0,.7),0,len(pal)-1));k,c,cc=pal[i];h=r.integers(3,6) if tall else 2
            for j in range(h):s.dot(x,y+j,s.G[1 if j>1 else 2])
            s.dot(x-1,y+h-2,s.G[3]);s.dot(x+1,y+h-1,s.G[1])
            if k=='d':[s.dot(x+a,y+b,c) for a,b in((0,-1),(-1,0),(1,0),(0,1))];s.dot(x,y,cc)
            elif k=='s':[s.dot(x,y-b,c if b%2 else cc) for b in range(5)];s.dot(x-1,y,c);s.dot(x+1,y,cc);s.dot(x+1,y-2,c)
            elif k=='b':s.dot(x,y,c);s.dot(x+1,y,cc);s.dot(x,y-1,c)
            else:s.dot(x,y,c);s.dot(x,y-1,cc)
    def path(s,pts,w,R=None,seed=0,k=2):
        R=ramp('#8d7358','#b8986f','#d3b586','#e6cda0','#f3e2be') if R is None else R;d=np.full((s.H,s.W),1e9)
        for (a,b),(c,e) in zip(pts,pts[1:]):t=np.clip(((s.X-a)*(c-a)+(s.Y-b)*(e-b))/((c-a)**2+(e-b)**2+1e-9),0,1);d=np.minimum(d,np.hypot(s.X-a-(c-a)*t,(s.Y-b-(e-b)*t)*1.15))
        d=d+vn(s.W,s.H,9,seed+31)*3.2;m=(d<w)&(s.kind==0);t=2.6+vn(s.W,s.H,18,seed+8)*.9+bay(s.H,s.W)*.7-np.clip((d-w+3)/3,0,1)*1.3;s.f[m]=tone(R,t)[m];s.kind[m]=k;r=RNG(seed)
        ys,xs=np.nonzero(m)
        for i in r.integers(0,len(ys),len(ys)//45):y,x=ys[i],xs[i];s.dot(x,y,R[1],k);s.dot(x+1,y,R[4],k);s.dot(x,y+1,R[0],k)
        e=(d>=w)&(d<w+1.6)&(s.kind==0);s.f[e]=s.G[1]
    def cobble(s,x0,y0,x1,y1,seed=0):
        r=RNG(seed);m=(s.X>=x0+vn(s.W,s.H,8,seed)*3)&(s.X<x1+vn(s.W,s.H,8,seed+1)*3)&(s.Y>=y0+vn(s.W,s.H,8,seed+2)*3)&(s.Y<y1+vn(s.W,s.H,8,seed+3)*3)&(s.kind==0);s.f[m]=H('#8d8272');s.kind[m]=3;R=ramp('#8b8580','#a69e94','#beb5a6','#d3cab8','#e6dfce')
        for j,y in enumerate(range(y0-2,y1+2,5)):
            for x in range(x0-4+(j%2)*3,x1+4,7):
                q=r.integers(1,4);w=r.integers(5,7);X=x+r.integers(0,2)
                for a in range(w):
                    for b in range(4):
                        if (a in(0,w-1)) and b in(0,3):continue
                        s.dot(X+a,y+b,R[int(np.clip(q+(b==0)-(b==3),0,4))],3)
                if r.random()<.12:s.dot(X-1,y+2,s.G[3],3);s.dot(X-1,y+1,s.G[2],3)
    def water(s,fn,R=None,seed=0,lily=0,shore=1):
        R=ramp('#1f4a66','#2c6484','#3f82a0','#66a8b8','#a5d3d2') if R is None else R;d=fn(s.X,s.Y)+vn(s.W,s.H,16,seed+3)*5;m=d<0;t=1.6+np.clip((d+16)/16,0,1)*1.4+vn(s.W,s.H,26,seed)*.6+bay(s.H,s.W)*.7;s.f[m]=tone(R,t)[m];s.kind[m]=5;r=RNG(seed)
        e=(d>=0)&(d<3.5);s.f[e]=tone(ramp('#6d6a55','#a09670','#cdbf92'),1+bay(s.H,s.W)*2)[e];s.kind[e]=6
        ys,xs=np.nonzero(d<-3)
        for i in r.integers(0,max(1,len(ys)),len(ys)//75):
            for a in range(r.integers(3,9)):s.dot(xs[i]+a,ys[i],R[4] if a%5 else R[3],5)
        ys,xs=np.nonzero((d>-7)&(d<1))
        if shore:
            for i in r.integers(0,max(1,len(ys)),len(ys)//16):
                h=r.integers(5,12);x,y=xs[i],ys[i]
                if 0<=y-h:
                    for a in range(h):s.f[y-a,x]=s.G[1 if a<h/2 else 3]
                    if r.random()<.3:s.f[max(0,y-h):y-h+3,x]=H('#7a4a30')
        ys,xs=np.nonzero((d<-6)&(d>-30))
        for i in r.integers(0,max(1,len(ys)),lily):
            x,y=xs[i],ys[i];[s.dot(x+a,y+b,'#5d9a58' if b<1 else '#3c7550',5) for a in range(-3,4) for b in range(-1,2) if a*a/9+b*b/1.6<1.05 and not(a>0 and b==0)]
            if r.random()<.55:s.dot(x,y-1,'#fff6f2',5);s.dot(x-1,y-1,'#f6c8d4',5);s.dot(x+1,y-1,'#f6c8d4',5);s.dot(x,y-2,'#ffffff',5)
        s.wd=d
    def plot(s,tx,ty,nx,ny,kind,ox=0,oy=0,R=None,seed=0):
        R=ramp('#3f2a2a','#5b3d32','#74503c','#8d6849','#a5805c') if R is None else R;T=24;r=RNG(seed+tx*31+ty)
        for j in range(ny):
            for i in range(nx):
                x,y=ox+(tx+i)*T,oy+(ty+j)*T;Y,X=grid(T-2,T-2);t=2.0+np.array([.9,.5,-.1,-.8,-1.1,-.2])[Y%6]*.8+(r.random((T-2,T-2))-.5)*1.1;t[0]=.3;t[-1]=3;s.f[y+1:y+T-1,x+1:x+T-1]=tone(R,t)[:max(0,min(T-2,s.H-y-1))];s.kind[y+1:y+T-1,x+1:x+T-1]=7
                for k in range(T):
                    if r.random()<.5:s.f[min(s.H-1,y+k),x]=s.G[2+r.integers(2)]
                    if r.random()<.5:s.f[y,min(s.W-1,x+k)]=s.G[2+r.integers(2)]
                kk=kind(i,j) if callable(kind) else kind
                if kk:s.crop(kk,x,y,r)
    def crop(s,k,x,y,r):
        T=24
        if k=='wheat' or k=='rye':
            RR=GOLD if k=='wheat' else ramp('#6d6a3c','#97924c','#c0b562','#dccf85','#f2e9b4')
            for row in range(4):
                c=Cv(T,17)
                for a in range(1,T-1,2):
                    t=r.integers(-1,2);h=r.integers(11,15);[c.r(a+(t if q>h*.6 else 0),16-q,1,1,RR[1 if q<4 else 2]) for q in range(h-4)];X=a+t
                    for q in range(5):c.r(X,17-h+q,1,1,RR[4 if q<2 else 3]);c.r(X+(1 if q%2 else -1),17-h+q,1,1,RR[3 if q%2 else 2])
                s.items.append((y+7+row*5,c.im(None),x-1,y+7+row*5-17,0))
        elif k=='rape':
            for row in range(4):
                c=Cv(T,15)
                for a in range(0,T,1):
                    for q in range(r.integers(7,10)):c.r(a,14-q,1,1,['#5a8a45','#7fae4c','#3f6f45'][(q+a)%3])
                for a in range(T):
                    top=r.integers(0,3)
                    for b in range(top,9):
                        if r.random()<.93-(b>6)*.45:c.r(a,b,1,1,['#fff3a0','#ffe650','#ffd93a','#f2bf28','#d99c24'][int(np.clip((b-top)*.55+r.normal(0,.7),0,4))])
                s.items.append((y+7+row*5,c.im(None),x-1,y+7+row*5-15,0))
        elif k in('carrot','potato','cabbage','straw','beet'):
            for j in range(2):
                for i in range(3 if k!='cabbage' else 2):
                    n=3 if k!='cabbage' else 2;X,Yb=x+(i+.5)*T/n,y+11+j*11;q=Sp(12,12)
                    if k=='cabbage':q.e(6,7.5,0,5.4,4.2,3,ramp('#2f5f58','#4a8570','#74ab86','#a4cba0','#d3e6bd')).e(6,7,3,3,2.5,2,ramp('#4a8570','#74ab86','#a4cba0','#d3e6bd','#f0f6d6'))
                    elif k=='carrot':
                        for a in(-40,-15,15,40):q.e(6+a*.06,5.2,abs(a)*-.02,1.3,4.2,1,GRN2,rot=a)
                        q.e(6,10,3,2,1.7,1.6,OR)
                    elif k=='potato':
                        q.e(6,6.5,0,4.4,3.6,3,GRN).e(4.5,5.5,2,2,1.7,1.5,GRN2);q.px(6,3,'#fff6ea',2,1).px(4,5,'#f5d7e6',1,1)
                    elif k=='beet':q.e(6,6,0,3.6,4,3,ramp('#2f5b3c','#4d8a48','#8a3a4a','#b8526a','#e08a90'))
                    else:q.e(6,7.4,0,4.6,3.2,3,GRN2);[q.px(a,b,'#e2404a',2,2).px(a,b,'#ff9a8a',1,1) for a,b in((3,8),(7,6),(8,9))]
                    s.items.append((Yb+5,q.out(inner=9),int(X-7),int(Yb-7),0))
        elif k=='flower':
            for j in range(3):
                for i in range(4):
                    c=['#e8566a','#f6c944','#f4f0ea','#9a7fe0','#f29a5a'][(i+j*2)%5];q=Cv(7,12);q.r(3,5,1,7,'#4d8a48').r(2,8,1,1,'#76b054').r(4,9,1,1,'#76b054');[q.r(3+a,3+b,1,1,c) for a in range(-2,3) for b in range(-2,3) if a*a+b*b<6];q.r(3,3,1,1,'#ffe9a0').r(2,1,2,1,np.minimum(255,H(c)*1.18));s.items.append((y+9+j*7,q.im('#3a4a3a'),x+i*6-1,y+9+j*7-13,0))
        elif k=='sprout':
            for j in range(3):
                for i in range(4):X,Y=x+4+i*6,y+6+j*7;s.f[Y,X]=H('#7fb653');s.f[Y-1,X-1]=H('#a9d468');s.f[Y-1,X+1]=H('#a9d468')
    def add(s,im,x,base,sh=1,glow=None,z=0,center=1):
        if center:x=int(x-im.width/2)
        s.items.append((base+z,im,int(x),int(base-im.height+1),sh))
        for g in glow or[]:s.glow.append((x+1+g[0],base-im.height+1+g[1],g[2]))
    def bld(s,c,x,base,depth=30,sl=.55):
        im=c.im();h=min(60,(c.h-c.D if hasattr(c,'D') else c.h-c.yw)+14);X0=x+im.width-1-c.ov;q=int(h*sl);s.items.append((base,im,int(x),int(base-im.height+1),0));s.bs=getattr(s,'bs',[]);s.bs.append((x+c.ov,base,X0,q,depth));
        for g in c.glow:s.glow.append((x+1+g[0],base-im.height+1+g[1],g[2]))
        # foot of the wall
        r=RNG(int(x));
        for a in range(int(x+c.ov),int(X0)):
            if r.random()<.45:
                h2=r.integers(2,6);t=Cv(3,7);t.r(1,7-h2,1,h2,s.G[1+r.integers(3)]);
                if r.random()<.18:t.r(0,6-h2 if h2<6 else 0,2,2,['#f4f0ea','#e8566a','#f6c944','#8fa4ee'][r.integers(4)])
                s.items.append((base+1,t.im(None),a-2,base-6,0))
    def render(s,shade=(.56,.62,.78)):
        S=np.zeros((s.H,s.W),bool)
        for x0,b,x1,q,d in getattr(s,'bs',[]):
            for j in range(d):
                y=int(b-j);k=int(q*min(1,(j+2)/9));
                if 0<=y<s.H:S[y,max(0,int(x1)):max(0,min(s.W,int(x1+k)))]=1
            S[int(b):int(b)+2,max(0,int(x0)):int(x1)]=1
        for b,im,x,y,sh in s.items:
            if not sh:continue
            a=np.asarray(im)[...,3]>0;ys,xs=np.nonzero(a);h=im.height-1-ys
            if sh==1:X=np.rint(x+xs+h*.5).astype(int);Yy=np.rint(b-1-h*.27).astype(int)
            else:
                X=np.rint(x+xs).astype(int);Yy=np.rint(b-h*.12).astype(int)
            for o in(0,1):m=(X+o>=0)&(X+o<s.W)&(Yy>=0)&(Yy<s.H);S[Yy[m],(X+o)[m]]=1
        s.f[S]=s.f[S]*np.array(shade)
        for b,im,x,y,sh in sorted(s.items,key=lambda q:q[0]):
            a=np.asarray(im);h,w=a.shape[:2];x0,y0,x1,y1=max(0,x),max(0,y),min(s.W,x+w),min(s.H,y+h)
            if x1<=x0 or y1<=y0:continue
            p=a[y0-y:y1-y,x0-x:x1-x];m=p[...,3]>0;s.f[y0:y1,x0:x1][m]=p[m][...,:3]
        return s
    def save(s,name,post=None):
        f=s.f if post is None else post(s.f);o=np.clip(f,0,255).astype(np.uint8);Image.fromarray(o).save(name+'1.png');Image.fromarray(o).resize((s.W*4,s.H*4),0).save(name+'.png')
def smoke(s,x,y,seed=0,R=None):
    R=ramp('#b4bcc4','#d2d8da','#eaece8','#fbfaf4') if R is None else R
    for i,(dx,dy,q) in enumerate(((0,0,2.4),(3,-7,3.4),(8,-14,4.4),(15,-20,5),(24,-25,4.2))):
        c=Sp(16,14).e(8,7,0,q*1.15,q*.85,3,R).out(line=False)
        if i>2:a=np.array(c);a[(np.add.outer(np.arange(a.shape[0]),np.arange(a.shape[1]))%2)==1,3]=0;c=Image.fromarray(a)
        s.items.append((999,c,int(x+dx-8),int(y+dy-8),0))
def flag(h=92):
    s=Cv(38,h);s.r(3,2,2,h-2,'#f7f4ea');s.r(5,2,1,h-2,'#b3b4c0');s.r(2,0,4,3,'#f0c448')
    for x in range(26):
        o=int(round(1.6*np.sin(x*.42)));k=1+.12*np.cos(x*.42)
        for y in range(17):c=H('#f7cd3f') if (7<=x<11 or 7<=y<10) else H('#2f6cb0');s.r(6+x,5+y+o,1,1,np.minimum(255,c*k))
    return s.im('#29344a')
def maypole(h=104):
    s=Cv(62,h);cx=31;r=RNG(4);s.r(cx-1,0,3,h,'#4d8a48')
    def leaf(x,y):s.r(int(x),int(y),2,2,['#3f7a45','#5fa04e','#8cc05c','#2f6240'][r.integers(4)]);r.random()<.13 and s.r(int(x),int(y),1,1,['#ffffff','#f6c944','#e8566a','#7f9aee'][r.integers(4)])
    for y in range(0,h-1):
        for _ in range(3):leaf(cx+r.integers(-2,2),y)
    for x in range(-25,26):
        for _ in range(4):leaf(cx+x,24+r.integers(-2,2))
    for k in(-1,1):
        for a in np.arange(0,6.29,.05):
            for _ in range(2):leaf(cx+k*19+np.cos(a)*9+r.uniform(-1,1),39+np.sin(a)*11+r.uniform(-1,1))
        s.r(cx+k*19,26,1,4,'#2f6240')
    for k,c in((-1,'#2f6cb0'),(1,'#f7cd3f')):[s.r(cx+k*(2+j//5)+int(np.sin(j*.4)*1.5),4+j,2,1,c) for j in range(18)]
    return s.im('#24402f')
def laundry(w=62):
    s=Cv(w,34);[s.r(x,4,2,30,WOOD[3]) for x in(0,w-2)];[s.r(x,5+int(3*np.sin(x/w*3.14)),1,1,'#efe9dc') for x in range(w)]
    for x,ww,h,c in((6,9,14,'#f7f4ea'),(17,7,11,'#5d8ec4'),(26,12,16,'#f3e3c0'),(40,7,10,'#d8565a'),(49,8,13,'#f7f4ea')):
        y=6+int(3*np.sin((x+ww/2)/w*3.14));C=H(c)
        for a in range(ww):s.r(x+a,y,1,h+int(np.sin(a*.9+x)*1.2),C*(1.0-.12*(a%4==3)))
        s.r(x,y,ww,1,C*.85);s.r(x+1,y-1,1,2,'#8a5c3c');s.r(x+ww-2,y-1,1,2,'#8a5c3c')
    return s.im('#3a3440')
def boat():
    s=Cv(40,18);R=ramp('#5a3a30','#8a5a40','#b98058','#dca878')
    for y in range(12):
        a=int(20*np.sqrt(1-((y-3)/10)**2)) if y>3 else 20-(3-y);s.r(20-a,y+3,2*a,1,R[2 if y<7 else 1])
    for y in range(6):a=16-y;s.r(20-a,y+4,2*a,1,R[0])
    for x in(10,20,29):s.r(x,3,3,7,R[3])
    s.r(0,3,40,1,'#f3efe4');s.l(26,9,39,1,'#e6c890',2,1);return s.im()
def jetty(w=54):
    s=Cv(w,22);[s.r(x,12,3,10,WOOD[1]) for x in range(2,w-3,15)]
    for x in range(0,w,4):s.r(x,2,4,12,GREYL[4 if (x//4)%3 else 3]);s.r(x+3,2,1,12,GREYL[1]);s.r(x,2,3,1,GREYL[5])
    s.r(0,13,w,2,GREYL[1]);return s.im()
def well():
    s=Sp(30,36);s.cap([(4,30,0,1.2),(4,10,0,1.2)],WOOD).cap([(26,30,0,1.2),(26,10,0,1.2)],WOOD).cap([(4,14,0,.9),(26,14,0,.9)],WOOD);im=s.out();c=Cv(32,38);c.t(0,0,np.asarray(im).astype(np.float32),np.asarray(im)[...,3]>0)
    for y in range(9):a=3+int(y*1.45);c.r(16-a,y,2*a,1,TILE[3 if y%3 else 1]);
    r=RNG(1)
    for y in range(26,38,4):
        for x in range(3+(y//4%2)*2,28,6):q=STONE[r.integers(2,5)];c.r(x,y,5,3,q);c.r(x,y,5,1,np.minimum(255,q*1.15));c.r(x,y+3,5,1,STONE[0])
    c.r(3,24,26,3,STONE[4]);c.r(6,25,20,2,'#243040');c.r(15,14,1,8,'#d8c49a');c.r(13,20,5,4,WOOD[3]);return c.im()
def bales(n=3):
    s=Sp(44,26);P=[(9,17),(27,17)]+([(18,8)] if n>2 else[])
    for x,y in P:s.e(x+5,y,-3,8,8,3,np.array(GOLD)*.8).e(x,y,2,8,8,1.2,GOLD).e(x,y,3.3,5,5,.6,np.array(GOLD)*.9).e(x,y,4,2.2,2.2,.5,GOLD)
    return s.out(inner=1)
def pot(c='#e8566a',seed=0):
    s=Cv(12,17);r=RNG(seed);s.r(2,10,8,2,'#d98a5c');s.r(3,12,6,5,'#b9643f');s.r(3,12,1,5,'#e0a070')
    for _ in range(46):a=r.uniform(0,6.28);u=np.sqrt(r.random())*5.3;s.r(int(6+np.cos(a)*u),int(6+np.sin(a)*u*.9),1,1,[c,c,'#4d8a48','#76b054',tuple(np.minimum(255,H(c)*1.2))][r.integers(5)] if True else c)
    return s.im('#3a2a30')
def bush(w,h,R,fl=None,seed=0,n=26):
    s=Sp(w,h);r=RNG(seed)
    for i in range(n):a=i*2.4;u=np.sqrt((i+.5)/n);s.e(w/2+np.cos(a)*u*(w/2-4),h*.55+np.sin(a)*u*(h*.38),5*(1-u*u),w*.13+1.5,h*.16+1.2,3,R)
    im=np.array(s.out(inner=2))
    if fl:
        for _ in range(w*h//9):
            x,y=r.integers(1,w),r.integers(1,int(h*.85))
            if im[y,x,3]>0 and im[y,min(w,x+1),3]>0:im[y,x,:3]=H(fl[r.integers(len(fl))]);im[y,x+1,:3]=H(fl[r.integers(len(fl))])
    return Image.fromarray(im)
def cart():
    s=Cv(54,30);
    for x in range(10,46,5):s.r(x,8,5,12,WOOD[3] if x%2 else WOOD[4]);s.r(x+4,8,1,12,WOOD[1])
    s.r(9,7,38,2,WOOD[4]);s.r(9,19,38,2,WOOD[1]);s.l(46,18,53,24,WOOD[3],1,2)
    r=RNG(3)
    for _ in range(90):x,y=r.integers(11,44),r.integers(1,8);s.r(x,y+(abs(x-28)>12)*2,2,1,['#e8566a','#f0a03c','#76b054','#f7e08a','#d0803a'][r.integers(5)])
    for cx in(17,39):
        for a in np.arange(0,6.29,.06):s.r(round(cx+np.cos(a)*7),round(22+np.sin(a)*7),1,1,WOOD[0]);s.r(round(cx+np.cos(a)*6),round(22+np.sin(a)*6),1,1,WOOD[4])
        for k in range(6):s.l(cx,22,cx+np.cos(k*1.047)*5,22+np.sin(k*1.047)*5,WOOD[3])
        s.r(cx-1,21,3,3,WOOD[1])
    return s.im()
def timber(w,hh,seed=0,p=19):
    t=plaster(w,hh,seed);c=Cv(w,hh);c.t(0,0,t);B=TIMB
    def v(x):c.r(x,0,3,hh,B[2]);c.r(x,0,1,hh,B[3]);c.r(x+2,0,1,hh,B[1])
    for y in(0,hh//2,hh-5):c.r(0,y,w,3,B[2]);c.r(0,y,w,1,B[3]);c.r(0,y+2,w,1,B[1])
    for x in range(0,w-2,p):v(x)
    v(w-3);return c.a[...,:3]
def thatchhouse(W,hw,hr,wall,seed=0,chim=None):
    s=wallroof(W,hw,hr,wall,lambda w,h:thatch(w,h,seed),seed=seed,corner=0,vind=0,chim=chim,ov=6);y=s.yw
    # ridge straw with crossed wooden riders
    s.r(0,12,s.w,6,THATCH[2]);s.r(0,12,s.w,2,THATCH[4]);s.r(0,17,s.w,1,THATCH[0])
    for x in range(4,s.w-4,9):s.l(x,20,x+5,9,TIMB[3],2,1);s.l(x+5,20,x,9,TIMB[2],1,1)
    if chim:
        for cx in chim:s.r(cx,2,13,20,WHT[3]);s.r(cx,2,2,20,WHT[4]);s.r(cx+10,2,3,20,WHT[1]);s.r(cx-1,1,15,3,'#b85c48');s.r(cx-1,3,15,1,'#7a3830')
    return s
def stork():
    s=Cv(34,34);r=RNG(1)
    for _ in range(170):x,y=r.integers(5,29),r.integers(25,32);s.r(x,y,r.integers(2,5),1,WOOD[r.integers(1,5)])
    s.r(16,16,1,10,'#e2583a');s.r(19,17,1,9,'#e2583a')
    for y in range(8):a=int(6*np.sqrt(1-((y-3.5)/4.5)**2));s.r(18-a,9+y,2*a,1,WHT[4 if y<4 else 3])
    s.r(20,11,7,4,'#2a2430');s.r(24,14,4,2,'#2a2430');s.l(13,10,11,4,WHT[4],2,2);s.r(9,2,4,4,WHT[4]);s.r(10,3,1,1,'#2a2430');s.l(2,6,8,4,'#e2583a',1,1);s.l(3,6,8,5,'#c0432c',1,1);return s.im()
def mill():
    """Dutch windmill with thatched body, four sails"""
    s=Cv(116,138);cx=58;T=thatch(70,80,4,ramp('#3a2c30','#5a463e','#7a6250','#9a8065','#b89c7a','#d4bc98'))
    for y in range(70):
        a=int(17+y*.17);s.t(cx-a,46+y,np.asarray(T[y:y+1,:2*a])*(1.12-.45*np.linspace(0,1,2*a)**1.5)[None,:,None])
    for y in range(20):
        a=30;p=plaster(60,1,y);s.t(cx-a,116+y,p*(1.03-.3*np.linspace(0,1,60)**2)[None,:,None])
    s.r(cx-34,112,68,4,WOOD[3]);s.r(cx-34,112,68,1,WOOD[4]);s.r(cx-34,115,68,1,WOOD[0])
    for x in range(cx-34,cx+34,6):s.r(x,104,1,9,WHT[3])
    s.r(cx-34,104,68,1,WHT[4]);door(s,cx-7,119,14,16,'#3f7f6a',top=0);window(s,cx-6,84,12,13);window(s,cx-24,120,11,10,rows=1);window(s,cx+13,120,11,10,rows=1)
    for y in range(20):a=int(19*np.sqrt(1-((y-19)/20)**2));s.t(cx-a,28+y,planks(2*a,1,FALU,4,y)*(1.1-.35*np.linspace(0,1,2*a))[None,:,None])
    hx,hy=cx,42
    for k in range(4):
        a=.42+k*np.pi/2;dx,dy=np.cos(a),np.sin(a);nx,ny=-dy,dx
        for q in range(12,50):
            for o in range(1,10):
                X,Y=hx+dx*q+nx*o,hy+dy*q+ny*o
                if 0<=X<116 and 0<=Y<138:s.r(X,Y,1,1,WOOD[4] if (q%6==0 or o==9) else '#efe6d2' if (q//1+o)%7 else '#d5c9b2')
        s.l(hx,hy,hx+dx*51,hy+dy*51,WOOD[1],2,2)
    s.r(hx-2,hy-2,6,6,WOOD[2]);s.r(hx-1,hy-1,3,3,WOOD[4]);return s
def goose(f=0):
    s=Sp(26,24);R=WHITE if f==0 else ramp('#4a4650','#6f6a70','#958e8e','#b8b0a8','#d6cfc4')
    s.cap([(10,21,0,.7),(10,16,0,.7)],OR).cap([(14,21,2,.7),(14,16,2,.7)],OR).e(12,14,0,8,4.6,4,R,rot=6).e(5,12,0,3,1.6,2,R,rot=30).e(12,13,3,5,2.8,2,R,lift=-.05).cap([(18,13,1,2.2),(20,8,1,1.6),(20,5,1,1.7)],R).e(20,4.6,2,2.3,2,2,R).cap([(22,5,2,1.0),(24.5,5.6,2,.6)],OR);s.px(20,4,'#241a22');return s.out()
def goat(R=None):
    R=ramp('#5a4a44','#86705f','#b39c80','#d6c4a4','#f0e4ca') if R is None else R
    s=Sp(40,36)
    for x,z in((10,-4),(26,-4)):s.cap([(x,24,z,1.8),(x,33,z,1.3)],BRN)
    for x,z in((13,3),(29,3)):s.cap([(x,24,z,2),(x,33,z,1.4)],R)
    s.e(20,19,0,12.5,6.6,5,R).e(28,18,1,5,5.5,5,R).e(8,15,0,2.2,3,2,R,rot=-30).cap([(29,16,2,3.6),(32,9,2,3)],R).e(34,9,3,4.6,2.9,3,R,rot=22).cap([(32,6,2,1),(30,2,2,.7),(27,0.8,2,.5)],TAN).e(29.5,8.5,3,2.6,1.1,1,BRN,rot=-10).cap([(34,12,3,.9),(33.5,16,3,.4)],WHITE)
    s.px(34,8,'#241a22',1,2);s.px(38,10,'#7a4a44',1,1);return s.out()
def hassja(w=60):
    """hay drying rack"""
    s=Cv(w,40);r=RNG(3)
    for x in(4,w//2,w-6):s.r(x,2,2,38,WOOD[2]);s.r(x,2,1,38,WOOD[4])
    for y in(8,17,26):
        for x in range(2,w-3):
            L=r.integers(6,10);c=GOLD if r.random()<.4 else ramp('#59623c','#7f8748','#a5a85a','#c8c676','#e4deA0')
            for q in range(L):s.r(x,y+q-3,1,1,c[int(np.clip(4-q*.45+r.normal(0,.5),0,4))])
        s.r(0,y+5,w,1,WOOD[1])
    return s.im()
def harbre():
    """log storehouse on posts"""
    W=54;s=Cv(W+16,84);o=8
    s.t(3,8,turf(W+10,24,4));s.r(3,8,W+10,2,'#a8cc6a');s.r(3,31,W+10,3,LOG[4]);s.r(3,34,W+10,1,LOG[0])
    s.t(o-3,35,logs(W+6,17,seed=3));s.r(o-4,51,W+8,3,LOG[5]);s.r(o-4,53,W+8,1,LOG[0]);s.t(o,54,logs(W,17,seed=4));s.r(o-1,71,W+2,2,LOG[1])
    for x in(o+1,o+W//2-3,o+W-8):s.r(x-1,73,9,2,STONE[4]);s.r(x+1,75,5,7,LOG[3]);s.r(x+1,75,1,7,LOG[5]);s.r(x-1,81,9,3,STONE[3])
    for x in range(o,o+W-2,6):s.r(x+1,38,4,11,LOG[1]);s.r(x+2,38,1,11,LOG[4])
    door(s,o+21,55,12,16,'#7d2c28',trim=LOG,top=0);s.r(o+18,73,18,3,LOG[4]);s.r(o+16,78,22,3,LOG[4]);s.r(o+16,80,22,1,LOG[1]);s.yw=30;s.ov=o;return s
def grade(s,mul,add,glowc='#ffb24e',amt=.9,k=5):
    def f(a):
        b=a*np.array(mul)+np.array(add);g=np.zeros((s.H,s.W))
        for x,y,r in s.glow:g=np.maximum(g,np.clip(1-np.hypot(s.X-x,(s.Y-y-6)*1.25)/r,0,1))
        g=np.floor(g*k+bay(s.H,s.W)+.0)/k;g=np.clip(g,0,1)[...,None]
        warm=np.minimum(255,a*np.array([1.12,.92,.68])+np.array([26,10,0]));return b*(1-g*amt)+warm*g*amt
    return f

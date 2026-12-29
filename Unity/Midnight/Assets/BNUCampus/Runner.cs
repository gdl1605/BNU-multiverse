using System.Collections.Generic;
using UnityEngine;
using static Bnu.Campus;

namespace Bnu
{
    public enum Item : byte { Empty, Chalk, Pen, Book, Paper, Card, Critter }
    public struct Command
    {
        public float x,z,yaw,pitch;
        public int buttons;
        public const int Run=1, Study=2, Use=4, Next=8, Cast=16, Hit=32, Throw=64,
            One=128, Two=256, Three=512, Drink=1024, Look=2048, Ride=4096, Jump=8192,
            Four=16384, SkillBio=32768, SkillEdu=65536, SkillEng=131072, SkillAI=262144, SkillAstro=524288, Crouch=1048576;
        public bool Has(int flag)=>(buttons&flag)!=0;
        public static int SkillFlag(int idx){
            switch(idx){
                case 0:return Cast;
                case 1:return SkillBio;
                case 2:return SkillEdu;
                case 3:return SkillEng;
                case 4:return SkillAI;
                case 5:return SkillAstro;
                default:return 0;
            }
        }
        public void ClearEdges()=>buttons&=Run|Study|Hit|Throw|Look;
#if !MIDNIGHT_SERVER
        public static Command FromKeys(float yaw,float pitch){
            int b=0;
            if(Bindings.Down(KeyCode.F))b|=Ride;
            if(Bindings.Down(KeyCode.Space))b|=Jump;
            if(Bindings.Held(KeyCode.LeftShift))b|=Run;
            if(Bindings.Held(KeyCode.E))b|=Study;
            if(Bindings.Down(KeyCode.E))b|=Use;
            if(Bindings.Down(KeyCode.R))b|=Next;
            if(Bindings.Held(KeyCode.Mouse0))b|=Hit;
            if(Bindings.Held(KeyCode.Mouse1))b|=Throw;
            if(Bindings.Down(KeyCode.Alpha1))b|=One;
            if(Bindings.Down(KeyCode.Alpha2))b|=Two;
            if(Bindings.Down(KeyCode.Alpha3))b|=Three;
            if(Bindings.Down(KeyCode.Alpha4))b|=Four;
            if(Bindings.Down(KeyCode.V))b|=Drink;
            if(Bindings.Down(KeyCode.C))b|=Crouch;
            return new Command{x=Bindings.Axis(KeyCode.D,KeyCode.A),z=Bindings.Axis(KeyCode.W,KeyCode.S),
                yaw=yaw,pitch=pitch,buttons=b|Look};
        }
#endif
    }
    // Owned by the map for one round. Shared by the desktop, web and dedicated simulation.
    public sealed class Bike {
        public Vector3 pos;
        public int rider=-1;
        public float yaw;
        public bool electric;
        public static Bike[] Park(){
            // Tucked neatly along each dorm entrance apron (verified against CampusWalls, never in road center).
            var doors=new[]{
                P(-416,57f),P(-416,12f),P(-550,88f),P(-550,191f),
                P(-644,-23f),P(-569,-23f),P(-489,-23f),P(-419,-23f),P(-336,-23f),P(-248,-22.2f),
                P(-661,297f),P(-661,230f)
            };
            var yaws=new float[]{0,0,180,0,0,0,0,0,0,0,180,180};
            var lot=new Bike[doors.Length*6];
            for(int i=0;i<lot.Length;i++)lot[i]=new Bike{pos=doors[i/6]+P((i%6-2.5f)*1.45f,0),yaw=yaws[i/6],electric=i%2==1};
            return lot;
        }
    }
    public sealed class Runner
    {
        public int id,team,book,ammo,cash=100;
        public readonly HashSet<int> cards=new HashSet<int>();
        public bool pen,bookOwned,stained,cup,redeemed,rescuable,exhausted;
        public float health=100,energy=100,yaw=6,pitch,grace=4,cooldown,math,study,coffee,observe,forecast;
        public float bioCd,aiCd,selfStun;
        public int copiedSkill=-1;
        public const int CritterMagSize=15,MouseShotgunMagSize=6;
        public const float CritterReloadTime=1.80f;
        public static int CritterMagCap(int kind)=>kind==3?MouseShotgunMagSize:CritterMagSize;
        public int critterKind=-1,critterMag;
        public float critterReload,adsBlend,fireRecoil;
        public bool aiming;
        public float timeLeft,hitTimer,flash,attackAnim;
        public string toast="",prompt="";
        public Item weapon;
        public Vector3 pos;
        public Round round;
        public Command input;
        public int serial,frame,cardCount;
        public bool ranged;
        public bool Walking=>round.State==Mode.Walk;
        public Runner(int id,int seed,int teams,Round shared=null){
            this.id=id;team=id%teams;round=new Round(seed,id);
            if(shared!=null){
                round.Attendance=shared.Attendance;
                round.Restore(shared.Seconds,Mode.Walk,0,0,0,0);
            }
            pos=Campus.Starts[team]+P((id/teams)*1.65f,0);
            yaw=team==3?180:0;
        }
        public void Tell(string msg,float duration=3){toast=msg;timeLeft=duration;}
        public void Award(){
            ammo+=24;weapon=Item.Chalk;
            Tell("学会 "+Round.Skills[(int)round.Subject]+"   ·   粉笔 +24");
        }
        public int ride=-1;
        public float velocity,jumpY,jumpVy;
        // Public pose only. The first four slots are critters, then chalk, pen, book and empty.
        public bool sprinting;
        public int ReplicaSlot=7;
        public int VisibleSlot {
            get {
                if(!Walking||ride>=0)return 7;
                if(weapon==Item.Critter&&critterKind>=0&&critterKind<4)return critterKind;
                if(weapon==Item.Chalk&&(ammo>0||attackAnim>0))return 4;
                return weapon==Item.Pen?5:weapon==Item.Book?6:7;
            }
        }
        public void WritePose(System.IO.BinaryWriter w){
            int slot=VisibleSlot;
            int flags=slot|(slot<4&&aiming?8:0)|(slot==6&&ranged&&attackAnim>0?16:0)|(sprinting?32:0);
            w.Write((byte)flags);
            w.Write((sbyte)Mathf.RoundToInt(Mathf.Clamp(pitch,-85f,85f)));
            w.Write((byte)Mathf.RoundToInt(Mathf.Clamp01(attackAnim/.36f)*255));
            w.Write((byte)Mathf.RoundToInt(Mathf.Clamp01((slot<4?critterReload:0)/CritterReloadTime)*255));
        }
        public void ReadPose(System.IO.BinaryReader r,bool self){
            byte flags=r.ReadByte();
            int tilt=r.ReadSByte();
            byte attack=r.ReadByte(),reload=r.ReadByte();
            // The viewer owns their camera and receives full inventory in the private block.
            if(self)return;
            int slot=ReplicaSlot=flags&7;
            weapon=slot<4?Item.Critter:slot==4?Item.Chalk:slot==5?Item.Pen:slot==6?Item.Book:Item.Empty;
            critterKind=slot<4?slot:-1;
            aiming=slot<4&&(flags&8)!=0;
            ranged=slot==4||(slot==6&&(flags&16)!=0);
            sprinting=(flags&32)!=0;
            pitch=Mathf.Clamp(tilt,-85,85);
            attackAnim=attack*(.36f/255);
            critterReload=reload*(CritterReloadTime/255);
        }


        public bool crouching;
        public float duck;
        public float Duck=>duck*duck*(3f-2f*duck);
        public float EyeOffset=>jumpY-.54f*Duck;
        public float HitCentre=>.98f-.30f*Duck;
        public void Stand(){crouching=false;duck=0;}
        public void Park(Campus map){
            if(ride<0)return;
            var cycle=map.bikes[ride];
            cycle.pos=pos;cycle.rider=-1;ride=-1;velocity=0;
        }
        public int Nearest(Campus map){
            int n=-1;float d=2.6f;
            for(int i=0;i<map.bikes.Length;i++){
                var c=map.bikes[i];if(c.rider!=-1)continue;
                float dist=Vector3.Distance(c.pos,pos);
                if(dist<d&&map.Clear(c.pos,pos)){d=dist;n=i;}
            }
            return n;
        }
        bool Cycle(Campus map,float dt){
            if(input.Has(Command.Ride)){
                if(ride>=0){Park(map);Tell("已下车",1);return false;}
                int i=Nearest(map);
                if(i>=0){
                    ride=i;map.bikes[i].rider=id;pos=map.bikes[i].pos;yaw=map.bikes[i].yaw;
                    study=0;Tell("已上车",2.8f);
                }
            }
            if(ride<0)return false;
            var bike=map.bikes[ride];
            float target=(bike.electric?6.5f:5.1f)*Mathf.Clamp(input.z,-.26f,1);
            float dv=(target>velocity?(bike.electric?3.8f:3.0f):7.8f)*dt;
            velocity+=Mathf.Clamp(target-velocity,-dv,dv);
            float steerInput=Mathf.Clamp(input.x,-1f,1f);
            float turnSpeed=Mathf.Abs(velocity)>0.4f?105f:65f;
            float revSign=velocity<-0.25f?-1f:1f;
            bike.yaw=Mathf.Repeat(bike.yaw+steerInput*turnSpeed*revSign*dt,360f);
            var delta=Quaternion.Euler(0,bike.yaw,0)*Vector3.forward*(velocity*Mathf.Min(.15f,dt));
            var old=pos;pos=map.Slide(pos,delta);bike.pos=pos;
            if((pos-old).sqrMagnitude<delta.sqrMagnitude*.15f)velocity=0;
            energy=Mathf.Min(100,energy+dt*3);prompt="";
            return true;
        }
        public void Move(float dt,Campus world){
            if(selfStun>0f){velocity=0;return;}
            if(Cycle(world,dt)){jumpY=0;jumpVy=0;Stand();return;}
            float step=Mathf.Min(.15f,dt);
            if(input.Has(Command.Crouch)&&jumpY<=0)crouching=!crouching;
            duck=Mathf.Clamp01(duck+(crouching?step/.29f:-step/.34f));
            // Space jump: exact 30 cm apex (v0^2 / (2*g) = 2.6833^2 / 24 = 0.30m)
            if(duck==0&&input.Has(Command.Jump)&&jumpY<=0.001f){jumpVy=2.6833f;}
            if(jumpY>0f||jumpVy>0f){
                jumpY+=jumpVy*step;
                jumpVy-=12f*step;
                if(jumpY<=0f){jumpY=0f;jumpVy=0f;}
            }
            var v=Vector3.ClampMagnitude(P(input.x,input.z),1);
            bool moving=v.sqrMagnitude>.04f;
            bool wantsRun=duck==0&&moving&&input.Has(Command.Run);
            if(energy<=0.01f){energy=0;exhausted=true;}
            bool run=sprinting=wantsRun&&!exhausted&&energy>0.01f;
            if(run){
                energy=Mathf.Max(0,energy-(coffee>0?4:8)*dt);
                if(energy<=0.01f){energy=0;exhausted=true;}
            }else{
                energy=Mathf.Min(100,energy+5*dt);
                if(exhausted&&energy>=20f)exhausted=false;
            }
            float aimSlow=(aiming?0.72f:1f)*(1f-.48f*Duck);
            pos=world.Slide(pos,Quaternion.Euler(0,yaw,0)*v*(Mathf.Min(.15f,dt)*(run?5.6f:3.2f)*aimSlow));
        }
        public void StepTimers(float dt){
            sprinting=false;
            coffee=Mathf.Max(0,coffee-dt);math=Mathf.Max(0,math-dt);cooldown=Mathf.Max(0,cooldown-dt);timeLeft=Mathf.Max(0,timeLeft-dt);
            grace=Mathf.Max(0,grace-dt);hitTimer=Mathf.Max(0,hitTimer-dt);flash=Mathf.Max(0,flash-dt);attackAnim=Mathf.Max(0,attackAnim-dt);forecast=Mathf.Max(0,forecast-dt);
            bioCd=Mathf.Max(0,bioCd-dt);aiCd=Mathf.Max(0,aiCd-dt);selfStun=Mathf.Max(0,selfStun-dt);
            fireRecoil=Mathf.Max(0,fireRecoil-dt*7.5f);
            if(critterReload>0f){
                critterReload-=dt;
                if(critterReload<=0f){
                    critterReload=0f;
                    if(critterKind>=0)critterMag=CritterMagCap(critterKind);
                }
            }
        }
    }
}

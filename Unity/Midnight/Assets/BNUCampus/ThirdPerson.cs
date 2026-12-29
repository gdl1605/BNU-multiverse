using UnityEngine;

namespace Bnu {
    public sealed partial class CampusGame {
        // All targets are in avatar coordinates. The rod ends match the ink mesh bind pose.
        const float UpperArm=.285f, Forearm=.300f;
        static Vector3 Tip(Transform root,Transform elbow){
            return root.InverseTransformPoint(elbow.TransformPoint(Vector3.down*Forearm));
        }
        static void Swing(Transform root,Transform shoulder,Transform elbow,int side,
                          float stride,int load,float phase,float run){
            SwingAngles(side,stride,load,phase,run,out float upper,out float fore,out float inward);
            Vector3 arm=new Vector3(side*(load<4?.30f:.16f),-Mathf.Cos(upper),Mathf.Sin(upper));
            Vector3 lower=new Vector3(-side*inward,Mathf.Sin(fore),Mathf.Cos(fore));
            shoulder.rotation=root.rotation*Quaternion.FromToRotation(Vector3.down,arm);
            elbow.rotation=root.rotation*Quaternion.FromToRotation(Vector3.down,lower);
        }
        // Two bone solve with an outward elbow pole for each side.
        static void Grip(Transform root,Transform arm,Transform elbow,int side,Vector3 target,float amount){
            if(amount<=0)return;
            Vector3 from=root.InverseTransformPoint(arm.position);
            Vector3 path=target-from;
            float length=Mathf.Clamp(path.magnitude,.04f,UpperArm+Forearm-.001f);
            Vector3 dir=path.normalized;
            Vector3 pole=Vector3.ProjectOnPlane(new Vector3(side*.55f,-1,-.38f),dir).normalized;
            float along=(length*length+UpperArm*UpperArm-Forearm*Forearm)/(2*length);
            Vector3 shoulderToElbow=dir*along+pole*Mathf.Sqrt(Mathf.Max(0,UpperArm*UpperArm-along*along));
            var lower=elbow.rotation;
            arm.rotation=Quaternion.Slerp(arm.rotation,root.rotation*Quaternion.FromToRotation(Vector3.down,shoulderToElbow),amount);
            elbow.rotation=Quaternion.Slerp(lower,root.rotation*Quaternion.FromToRotation(Vector3.down,dir*length-shoulderToElbow),amount);
        }
        void EquipAvatar(PlayerAvatar av,int slot){
            if(av.slot==slot)return;
            av.slot=slot;
            if(av.prop){av.prop.SetActive(false);Destroy(av.prop);}
            av.prop=null;av.body=av.left=av.right=null;av.skin=null;
            av.raise=av.aim=av.tuck=0;
            av.age=10;
            if(slot==7)return;
            if(slot<4){
                av.prop=CharacterRig.BuildHeldCritter(Map,slot,av.go.transform,out av.body,
                    out av.left,out av.right,out av.skin,false);
                av.prop.transform.localScale=Vector3.one*(slot==2?.83f:.88f);
            }else{
                Item item=slot==4?Item.Chalk:slot==5?Item.Pen:Item.Book;
                av.prop=CharacterRig.BuildHeldWeapon(Map,item,av.go.transform,false);
            }
        }
        void AnimateAvatar(PlayerAvatar av,Runner p,float dt,float distance){
            var root=av.go.transform;
            var rig=av.rig;
            int slot=IsRemoteClient?p.ReplicaSlot:p.VisibleSlot;
            bool changed=av.slot!=slot;
            EquipAvatar(av,slot);
            float response=1-Mathf.Exp(-dt*12);
            av.speed=Mathf.Lerp(av.speed,Mathf.Min(5.6f,distance/Mathf.Max(.001f,dt)),response);
            av.run=Mathf.Lerp(av.run,p.sprinting?1:0,response);
            float stride=Mathf.Clamp01(av.speed/3.2f)*(1-.48f*p.Duck);
            if(p.jumpY<=0)
                av.phase=Mathf.Repeat(av.phase+distance*Mathf.PI/Mathf.Lerp(Mathf.Lerp(1.57f,1.90f,av.run),1.06f,p.Duck),2*Mathf.PI);
            CharacterRig.Stride(rig,av.phase,stride*(.62f+.38f*av.run),p.Duck);
            // Positive phase sends the right thigh forward, so the left arm leads.
            float step=av.phase+Mathf.PI;
            Swing(root,rig.leftArm,rig.elbowL,-1,stride,7,step,av.run);
            Swing(root,rig.rightArm,rig.elbowR,1,stride,slot,step,av.run);
            float length=slot==4?.36f:slot<4?(slot==3?.16f:.1f):.23f;
            bool eventSeen=p.serial!=av.serial;
            av.serial=p.serial;
            if(eventSeen||(changed&&p.attackAnim>0))
                av.age=p.attackAnim>0?Mathf.Clamp(length-p.attackAnim,0,.075f):0;
            else av.age+=dt;
            if(!av.prop)return;
            var prop=av.prop.transform;
            Vector3 shoulder=root.InverseTransformPoint(rig.rightArm.position);
            Vector3 centre=shoulder-Vector3.right*.227f;
            float sway=Mathf.Sin(step-.37f)*stride;
            Quaternion turn;
            Vector3 contact;
            if(slot<4){
                if(p.critterReload>0){
                    float u=Mathf.Clamp01(1-p.critterReload/Runner.CritterReloadTime);
                    float lift=Mathf.SmoothStep(0,1,u/.12f)*Mathf.SmoothStep(0,1,(1-u)/.13f);
                    av.raise=av.aim=0;av.age=10;
                    ApplyCritterReloadPose(slot,u,false,prop,av.body,av.left,av.right,av.skin);
                    prop.localRotation=Quaternion.Euler(4,0,0);
                    Vector3 rest=Tip(root,rig.elbowR)-prop.localRotation*(av.right.localPosition*prop.localScale.x);
                    prop.localPosition=Vector3.Lerp(rest,centre+new Vector3(0,-.21f+.04f*lift,.35f),lift);
                    Grip(root,rig.leftArm,rig.elbowL,-1,root.InverseTransformPoint(av.left.position),lift);
                    Grip(root,rig.rightArm,rig.elbowR,1,root.InverseTransformPoint(av.right.position),lift);
                    return;
                }
                bool firing=av.age<.52f;
                av.aim=Mathf.MoveTowards(av.aim,p.aiming?1:0,dt*8);
                av.raise=Mathf.MoveTowards(av.raise,p.aiming||firing?1:0,dt*(firing?10:6));
                float raise=Mathf.SmoothStep(0,1,av.raise);
                float press=Mathf.SmoothStep(0,1,av.age/.09f)*(1-Mathf.SmoothStep(0,1,(av.age-.09f)/.14f));
                float kick=Mathf.Sin(Mathf.Clamp01((av.age-.08f)/.17f)*Mathf.PI);
                var aimRot=Quaternion.Euler(p.pitch,0,0);
                Vector3 aim=aimRot*new Vector3(-.09f*av.aim,.12f*av.aim,.535f-.05f*kick);
                Grip(root,rig.rightArm,rig.elbowR,1,shoulder+aim,raise);
                rig.head.localRotation*=Quaternion.Euler(p.pitch*.66f*raise,0,0);
                turn=Quaternion.Slerp(Quaternion.Euler(16-13*sway,-6,-7),aimRot*Quaternion.Euler(-8*kick,0,0),raise);
                av.body.localPosition=Vector3.zero;av.body.localRotation=Quaternion.identity;
                av.body.localScale=new Vector3(1-.06f*press,1-.045f*press,1+.04f*press);
                Students.SetNaiwaPose(av.skin,6,kick,press);
                contact=new Vector3(.038f*(1-.25f*press),.106f,slot==2?-.021f:-.041f)*prop.localScale.x;
            }else{
                float u=Mathf.Clamp01(av.age/length);
                float act=Mathf.SmoothStep(0,1,u/.23f)*Mathf.SmoothStep(0,1,(1-u)/.30f);
                bool toss=slot==4||slot==6&&p.ranged;
                float forward=Mathf.SmoothStep(0,1,(u-.25f)/.36f);
                Vector3 wind=toss?new Vector3(.13f,.28f,-.20f):new Vector3(.26f,.05f,-.11f);
                Vector3 strike=Quaternion.Euler(p.pitch,0,0)*new Vector3(-.115f,.04f,.545f);
                Vector3 goal=shoulder+Vector3.Lerp(wind,strike,forward);
                turn=Quaternion.Euler(27-19*sway,-12,17+12*sway);
                contact=new Vector3(.006f,slot==4?-.025f:-.059f,-.006f);
                if(slot==6){
                    av.tuck=Mathf.MoveTowards(av.tuck,p.sprinting?1:0,dt*6);
                    turn=Quaternion.Slerp(Quaternion.Euler(10,-74,-8),
                        Quaternion.LookRotation(Vector3.left,Vector3.forward+.12f*Vector3.up),av.tuck);
                    contact=Vector3.Lerp(new Vector3(.06f,-.08f,-.03f),new Vector3(.024f,.135f,-.044f),av.tuck);
                    Grip(root,rig.rightArm,rig.elbowR,1,centre+new Vector3(.27f,-.28f,.21f),av.tuck);
                }
                Grip(root,rig.rightArm,rig.elbowR,1,goal,act);
                turn=Quaternion.Slerp(turn,Quaternion.Euler(-35+115*forward+p.pitch,-10,12),act);
                av.prop.SetActive(!toss||u<.55f||u>.95f);
            }
            prop.localRotation=turn;
            prop.localPosition=Tip(root,rig.elbowR)-turn*contact;
        }
    }
}

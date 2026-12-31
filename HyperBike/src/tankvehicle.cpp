#include "precomp.h"

#include "tankvehicle.h"
#include "world.h"
#include "missile.h"

#define CREATE_CONTOURS (0)

#ifndef WIN32
// For rand()
#include <stdlib.h>
#endif

const char *SegmentNames[SEGMENT_END] = 
{
    "Head",
    "Chest",
    "UpperLegLeft",
    "UpperLegRight",
    "LowerLegLeft",
    "LowerLegRight",
    "FootLeft",
    "FootRight",
    "UpperArmLeft",
    "UpperArmRight",
    "LowerArmLeft",
    "LowerArmRight",

    "Body",
    "FrontWheel",
    "BackWheel",
};

inline SegmentType getSegmentTypeFromName(string s)
{
    for(int a=0;a<SEGMENT_END;a++)
    {
        if(string(SegmentNames[a])==s)
        {
            return SegmentType(a);
        }
    }
    return SEGMENT_END;
}

BodySegment::BodySegment(
    SegmentType _type,
    shared_ptr<sf::Sprite> _sprite,
    shared_ptr<sf::Sprite> _colorSprite,
    shared_ptr<sf::Sprite> _shadowSprite,
    b2Body* _rigidBody,
    SegmentType _parentType,
    b2Joint *_joint,
    JGTL::Vector2<float> _position,
    float _angle
    )
    :
type(_type),
sprite(_sprite),
colorSprite(_colorSprite),
shadowSprite(_shadowSprite),
rigidBody(_rigidBody),
parentType(_parentType),
joint(_joint),
position(_position),
defaultPosition(_position),
angle(_angle),
defaultAngle(_angle)
{
}

BodySegment::~BodySegment()
{
}

extern int TRACK_LENGTH;

template<class VecType>
inline bool wrapScreenPosition(TankVehicle *tank,VecType &type)
{
    if(type.x>(TRACK_LENGTH-800))
    {
        //cout << "WRAPPING POSITION BACKWARDS!\n";
        type.x -= TRACK_LENGTH;
        tank->lap++;
        return true;
    }
    else if(type.x<(-2000+800))
    {
        //cout << "WRAPPING POSITION FORWARDS!\n";
        type.x += TRACK_LENGTH;
        tank->lap--;
        return true;
    }
    return false;
}

template<class VecType>
inline bool wrapPhysicsPosition(VecType &type)
{
    if(type.x> WORLD_PHYSICS_RATIO*(TRACK_LENGTH-800) )
    {
        //cout << "WRAPPING POSITION BACKWARDS!\n";
        type.x -= TRACK_LENGTH*WORLD_PHYSICS_RATIO;
        return true;
    }
    else if(type.x< WORLD_PHYSICS_RATIO*(-2000+800) )
    {
        //cout << "WRAPPING POSITION FORWARDS!\n";
        type.x += TRACK_LENGTH*WORLD_PHYSICS_RATIO;
        return true;
    }
    return false;
}

sf::Color colorIDMap[14] = 
{
    sf::Color(128,0,0),
    sf::Color(0,128,0),
    sf::Color(0,0,128),

    sf::Color(255,0,0),
    sf::Color(0,255,0),
    sf::Color(0,0,255),

    sf::Color(128,128,0),
    sf::Color(0,128,128),
    sf::Color(128,0,128),

    sf::Color(255,255,0),
    sf::Color(0,255,255),
    sf::Color(255,0,255),

    sf::Color(0,0,0),
    sf::Color(255,255,255),
};

TankVehicle::TankVehicle(TankType type, int _ID, bool _useAI, string _name)
    : 
    GameObject(),
    name(_name),
    ID(_ID),
    stuntAnimationFrame(-1),
    backTireOnGround(0),
    frontTireOnGround(0),
    useAI(_useAI),
    commitToBackflip(false),
    laneDelta(0),
    lap(0),
    userGasOrBreak(0),
    userJets(0),
    userLaneDelta(0),
    speed(0),
    timeSinceMoved(0),
    hangTime(-10000),
    angleOnTakeoff(0),
    nameSFML(_name,world->font,12),
    ignoreParticles(false),
    timeInDriverRagdoll(0),
    angleSpeedFiltered(0.001),
    finishTime(0),
    lastFrameInAir(false),
    landAngleOffset(0)
{
    nameSFML.SetColor(sf::Color(255,255,255));

    memset(specialCounts,0,sizeof(unsigned short)*SPECIAL_END);

    scale=0.25;

    boostMeter=0;
    inBoost=false;

    dirtSystem = SPK_Copy(
        SPK::SFML::SFMLSystem,
        particleBaseSystems["Dirt"]->getSPKID()
        );
    engineSystem = SPK_Copy(
        SPK::SFML::SFMLSystem,
        particleBaseSystems["Engine"]->getSPKID()
        );

#if ENABLE_ENGINE_SOUND
    {
        sf::Sound sound;
        sound.SetBuffer(soundBufferMap["EngineRunning"][0]);
        sound.SetLoop(true);
        sound.SetVolume(0);
        soundLoopMap[string("Engine_")+JGTL::toString(ID)] = sound;
    }
#endif

	switch(type)
	{
	case SPACE_SHOOT:
        b2Body* rigidBody;
	    b2BodyDef bd;
        b2Joint *joint;
	    b2PolygonShape shape;
        b2CircleShape circleShape;
        b2RevoluteJointDef jd;
        b2PrismaticJointDef prismaticJointDef;
        b2LineJointDef lineJointDef;
        b2Vec2 anchor;
        b2Fixture *fixture;
        b2Filter filter;
		b2Vec2 axis;
        b2Vec2 boxArea;
        shared_ptr<sf::Sprite> sprite,colorSprite,shadowSprite;
        string name;
        const sf::Image* image;
        const sf::Image* colorImage;

        filter.groupIndex = -ID*2;

        {
            ifstream infile("data/Stunt_A.posang");

            pair<JGTL::Vector2<float>,float> posAng;
            string s;

            //Throw away first line
            infile >> s >> posAng.first.x >> posAng.first.y >> posAng.second;

            map<SegmentType,pair<JGTL::Vector2<float>,float> > stuntPos;
            while(true)
            {
                infile >> s >> posAng.first.x >> posAng.first.y >> posAng.second;
                if(s==string("FRAME"))
                {
                    stuntAnimation.push_back(stuntPos);
                }
                else if(infile.eof())
                {
                    stuntAnimation.push_back(stuntPos);
                    break;
                }
                else
                {
                    posAng.first *= scale;
                    stuntPos[getSegmentTypeFromName(s)] = posAng;
                }
            }
        }

        map<string,pair<b2Vec2,float> > namePosAngMap;

        ifstream infile("data/DriverBike.posang");

        string s;
        pair<b2Vec2,float> posAng;
        pair<JGTL::Vector2<float>,float> posAngScreen;
        while(true)
        {
            infile >> s >> posAng.first.x >> posAng.first.y >> posAng.second;
            if(infile.eof())
            {
                break;
            }

            posAngScreen.first.x = posAng.first.x*scale;
            posAngScreen.first.y = posAng.first.y*scale;
            posAngScreen.second = posAng.second;
            basePose[getSegmentTypeFromName(s)] = posAngScreen;

            posAng.first.x *= scale*WORLD_PHYSICS_RATIO;
            posAng.first.y *= scale*WORLD_PHYSICS_RATIO;
            namePosAngMap[s] = posAng;
        }


        const float BODY_FRICTION = 0.75f;
        const float BODY_RESTITUTION = 0.75f;

        struct BodyPartDefinition
        {
            SegmentType type;
            JGTL::Vector3<int> size;
            float weight;
            string jointTypeName;
            JGTL::Vector2<int> anchorShift;
            bool enableLimit;
            bool limitRelativeToParentAngle;
            float lowerLimit;
            float upperLimit;
            SegmentType parentType;

            int collisionCategory;
            string imageName;
            string colorImageName;
        };

        map<SegmentType,b2Body*> typeRigidBodyMap;

        {
            BodyPartDefinition driverDefinitions[] = 
            {
                {
                    SEGMENT_HEAD,
                    JGTL::Vector3<int>(70,0,BIKE_WIDTH),
                    7.1f,
                    "",
                    JGTL::Vector2<int>(0,0),
                    false,false,
                    0.0f, 0.0f,
                    SEGMENT_END,
                    COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE,
                    "Gfx/Driver/driver_head.png",
                    "Gfx/Driver/driver_head_2.png",
                },
                {
                    SEGMENT_CHEST,
                    JGTL::Vector3<int>(53,119,BIKE_WIDTH),
                    2.0f * 48.3f, //add 2x multiplier to chest weight to make it heavier
                    "RevoluteJoint",
                    JGTL::Vector2<int>(35,-47),
                    true,true,
                    -M_PI_4/2.0f, M_PI_4/2.0,
                    SEGMENT_HEAD,
                    COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE,
                    "Gfx/Driver/driver_body.png",
                    "Gfx/Driver/driver_body_2.png",
                },
                {
                    SEGMENT_UPPER_LEG_LEFT,
                    JGTL::Vector3<int>(43,109,BIKE_WIDTH),
                    10.5f,
                    "RevoluteJoint",
                    JGTL::Vector2<int>(-28,-5),
                    true,true,
                    -M_PI_4, M_PI_2,
                    SEGMENT_CHEST,
                    COLLISION_CATEGORY_DRIVER_LIMBS,
                    "Gfx/Driver/driver_leg_up.png",
                    "Gfx/Driver/driver_leg_up_2.png",
                },
                {
                    SEGMENT_UPPER_LEG_RIGHT,
                    JGTL::Vector3<int>(43,109,BIKE_WIDTH),
                    10.5f,
                    "RevoluteJoint",
                    JGTL::Vector2<int>(-28,-5),
                    true,true,
                    -M_PI_4, M_PI_2,
                    SEGMENT_CHEST,
                    COLLISION_CATEGORY_DRIVER_LIMBS,
                    "Gfx/Driver/driver_leg_up.png",
                    "Gfx/Driver/driver_leg_up_2.png",
                },
                {
                    SEGMENT_LOWER_LEG_LEFT,
                    JGTL::Vector3<int>(26,102,BIKE_WIDTH),
                    4.5f,
                    "RevoluteJoint",
                    JGTL::Vector2<int>(13,-35),
                    true,true,
                    0, M_PI_2*3/2,
                    SEGMENT_UPPER_LEG_LEFT,
                    COLLISION_CATEGORY_DRIVER_LIMBS,
                    "Gfx/Driver/driver_leg_down.png",
                    "Gfx/Driver/driver_leg_down_2.png",
                },
                {
                    SEGMENT_LOWER_LEG_RIGHT,
                    JGTL::Vector3<int>(26,102,BIKE_WIDTH),
                    4.5f,
                    "RevoluteJoint",
                    JGTL::Vector2<int>(13,-35),
                    true,true,
                    0, M_PI_2*3/2,
                    SEGMENT_UPPER_LEG_RIGHT,
                    COLLISION_CATEGORY_DRIVER_LIMBS,
                    "Gfx/Driver/driver_leg_down.png",
                    "Gfx/Driver/driver_leg_down_2.png",
                },
                {
                    SEGMENT_FOOT_LEFT,
                    JGTL::Vector3<int>(47,21,BIKE_WIDTH),
                    1.5f,
                    "RevoluteJoint",
                    JGTL::Vector2<int>(-1,-10),
                    true,true,
                    -M_PI_4/2.0f, M_PI_4/2.0f,
                    SEGMENT_LOWER_LEG_LEFT,
                    COLLISION_CATEGORY_DRIVER_LIMBS,
                    "Gfx/Driver/driver_feet.png",
                    "Gfx/Driver/driver_feet_2.png",
                },
                {
                    SEGMENT_FOOT_RIGHT,
                    JGTL::Vector3<int>(47,21,BIKE_WIDTH),
                    1.5f,
                    "RevoluteJoint",
                    JGTL::Vector2<int>(-1,-10),
                    true,true,
                    -M_PI_4/2.0f, M_PI_4/2.0f,
                    SEGMENT_LOWER_LEG_RIGHT,
                    COLLISION_CATEGORY_DRIVER_LIMBS,
                    "Gfx/Driver/driver_feet.png",
                    "Gfx/Driver/driver_feet_2.png",
                },
                {
                    SEGMENT_UPPER_ARM_LEFT,
                    JGTL::Vector3<int>(32,76,BIKE_WIDTH),
                    3.3f,
                    "RevoluteJoint",
                    JGTL::Vector2<int>(-10,-18),
                    false,false,
                    0, 0,
                    SEGMENT_CHEST,
                    COLLISION_CATEGORY_DRIVER_LIMBS,
                    "Gfx/Driver/driver_arm.png",
                    "Gfx/Driver/driver_arm_2.png",
                },
                {
                    SEGMENT_UPPER_ARM_RIGHT,
                    JGTL::Vector3<int>(32,76,BIKE_WIDTH),
                    3.3f,
                    "RevoluteJoint",
                    JGTL::Vector2<int>(-10,-18),
                    false,false,
                    0, 0,
                    SEGMENT_CHEST,
                    COLLISION_CATEGORY_DRIVER_LIMBS,
                    "Gfx/Driver/driver_arm.png",
                    "Gfx/Driver/driver_arm_2.png",
                },
                {
                    SEGMENT_LOWER_ARM_LEFT,
                    JGTL::Vector3<int>(26,91,BIKE_WIDTH),
                    2.5f,
                    "RevoluteJoint",
                    JGTL::Vector2<int>(-40,6),
                    true,true,
                    0, M_PI_2,
                    SEGMENT_UPPER_ARM_LEFT,
                    COLLISION_CATEGORY_DRIVER_LIMBS,
                    "Gfx/Driver/driver_hand.png",
                    "Gfx/Driver/driver_hand_2.png",
                },
                {
                    SEGMENT_LOWER_ARM_RIGHT,
                    JGTL::Vector3<int>(26,91,BIKE_WIDTH),
                    2.5f,
                    "RevoluteJoint",
                    JGTL::Vector2<int>(-40,6),
                    true,true,
                    0, M_PI_2,
                    SEGMENT_UPPER_ARM_RIGHT,
                    COLLISION_CATEGORY_DRIVER_LIMBS,
                    "Gfx/Driver/driver_hand.png",
                    "Gfx/Driver/driver_hand_2.png",
                },
            };

            typeRigidBodyMap.clear();
            driverSegments.first = SEGMENT_HEAD;
            for(int a=0;a<sizeof(driverDefinitions)/sizeof(BodyPartDefinition);a++)
            {
                name = SegmentNames[driverDefinitions[a].type];
                bd.type = b2_dynamicBody;
                bd.angle = namePosAngMap[name].second;
                bd.position = namePosAngMap[name].first;
                rigidBody = world->getBox2DWorld()->CreateBody(&bd);
                rigidBody->SetUserData(this);
                rigidBody->SetSleepingAllowed(false);
                rigidBody->SetBullet(true);
                rigidBody->setZWidth(driverDefinitions[a].size.z*WORLD_PHYSICS_RATIO);
                typeRigidBodyMap[driverDefinitions[a].type] = rigidBody;

                if(driverDefinitions[a].size.y==0)
                {
                    circleShape.m_radius = driverDefinitions[a].size.x/2*scale*WORLD_PHYSICS_RATIO;
	                fixture = rigidBody->CreateFixture(&circleShape, driverDefinitions[a].weight / (float(M_PI)*circleShape.m_radius*circleShape.m_radius) );
                }
                else
                {
                    boxArea = b2Vec2(driverDefinitions[a].size.x*scale*WORLD_PHYSICS_RATIO, driverDefinitions[a].size.y*scale*WORLD_PHYSICS_RATIO);
                    shape.SetAsBox(boxArea.x/2,boxArea.y/2);
	                fixture = rigidBody->CreateFixture(&shape, driverDefinitions[a].weight /(boxArea.x*boxArea.y) );
                }
                fixture->SetFriction(BODY_FRICTION);
                fixture->SetRestitution(BODY_RESTITUTION);
                if(driverDefinitions[a].collisionCategory==COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE)
                {
	                filter.categoryBits = COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE;
	                filter.maskBits = 0xFFFF & ~(COLLISION_CATEGORY_DRIVER_LIMBS);
                }
                else
                {
	                filter.categoryBits = COLLISION_CATEGORY_DRIVER_LIMBS;
	                filter.maskBits = 0xFFFF & ~(COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE);
                }
                fixture->SetFilterData(filter);

                if(driverDefinitions[a].anchorShift.x==-9999)
                {
	                anchor = rigidBody->GetWorldCenter();
                }
                else
                {
	                anchor = bd.position + b2Vec2(driverDefinitions[a].anchorShift.x*scale*WORLD_PHYSICS_RATIO,driverDefinitions[a].anchorShift.y*scale*WORLD_PHYSICS_RATIO);
                }

                if(driverDefinitions[a].jointTypeName==string(""))
                {
                    joint = NULL;
                }
                else if(driverDefinitions[a].jointTypeName==string("RevoluteJoint"))
                {
                    jd.enableLimit = driverDefinitions[a].enableLimit;
                    if(driverDefinitions[a].limitRelativeToParentAngle)
                    {
                        for(int b=0;;b++)
                        {
                            if(driverDefinitions[b].type==driverDefinitions[a].parentType)
                            {
                                jd.lowerAngle = namePosAngMap[SegmentNames[driverDefinitions[b].type]].second + driverDefinitions[a].lowerLimit;
                                jd.upperAngle = namePosAngMap[SegmentNames[driverDefinitions[b].type]].second + driverDefinitions[a].upperLimit;
                                break;
                            }
                        }
                    }
                    else
                    {
                        jd.lowerAngle = driverDefinitions[a].lowerLimit;
                        jd.upperAngle = driverDefinitions[a].upperLimit;
                    }
                    for(int b=0;;b++)
                    {
                        if(driverDefinitions[b].type==driverDefinitions[a].parentType)
                        {
                            jd.Initialize(typeRigidBodyMap[driverDefinitions[b].type], rigidBody, anchor);
                            break;
                        }
                    }
	                joint = world->getBox2DWorld()->CreateJoint(&jd);
                }
                else
                {
                    cout << "ERROR CREATING JOINT\n";
                }

                image = world->getImageFromName(driverDefinitions[a].imageName);
                sprite = shared_ptr<sf::Sprite>(new sf::Sprite(*image));
                sprite->SetOrigin(image->GetWidth()/2,image->GetHeight()/2);
                sprite->SetScale(scale,scale);
                colorImage = world->getImageFromName(driverDefinitions[a].colorImageName);
                colorSprite = shared_ptr<sf::Sprite>(new sf::Sprite(*colorImage));
                colorSprite->SetOrigin(image->GetWidth()/2,image->GetHeight()/2);
                colorSprite->SetScale(scale,scale);
                colorSprite->SetColor(colorIDMap[ID%14]);
                shadowSprite = shared_ptr<sf::Sprite>(new sf::Sprite(*sprite));
                shadowSprite->SetColor(sf::Color(0,0,0,50));
                shadowSprite->FlipY(true);
                world->addSprite(sprite,0);
                world->addSprite(shadowSprite,0);
                world->addSprite(colorSprite,0);
                BodySegment segment(
                    driverDefinitions[a].type,
                    sprite,
                    colorSprite,
                    shadowSprite,
                    rigidBody,
                    driverDefinitions[a].parentType,
                    joint,
                    JGTL::Vector2<float>(bd.position.x*PHYSICS_WORLD_RATIO,bd.position.y*PHYSICS_WORLD_RATIO),
                    bd.angle
                    );
                segments[driverDefinitions[a].type] = segment;
            }
            driverSegments.second = SEGMENT_BODY;
        }

        {
            BodyPartDefinition bikeDefinitions[] = 
            {
                {
                    SEGMENT_BODY,
                    JGTL::Vector3<int>(200,50,BIKE_WIDTH),
                    100.0f,
                    "",
                    JGTL::Vector2<int>(-40,6),
                    true,true,
                    0, M_PI_2,
                    SEGMENT_END,
                    COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE,
                    "Gfx/Bike/moto_body.png",
                    "Gfx/Bike/moto_body_2.png",
                },
                /*
                {
                    string("FrontShaft"),
                    JGTL::Vector3<int>(128,24,BIKE_WIDTH),
                    20.0f,
                    "PrismaticJoint",
                    JGTL::Vector2<int>(-9999,-9999), //-9999 means to use the center of the rigid body
                    false,false,
                    0, 0.2,
                    "Body",
                    COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE,
                    "Gfx/Bike/moto_arm_front.png",
                    "Gfx/Bike/moto_arm_front_2.png",
                },
                {
                    string("BackShaft"),
                    JGTL::Vector3<int>(142,51,BIKE_WIDTH),
                    20.0f,
                    "PrismaticJoint",
                    JGTL::Vector2<int>(-9999,-9999), //-9999 means to use the center of the rigid body
                    false,false,
                    0, 0.2,
                    "Body",
                    COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE,
                    "Gfx/Bike/moto_arm_back.png",
                    "Gfx/Bike/moto_arm_back_2.png",
                },
                */
                {
                    SEGMENT_FRONT_WHEEL,
                    JGTL::Vector3<int>(142,0,BIKE_WIDTH),
                    15.0f,
                    "LineJoint",
                    JGTL::Vector2<int>(-9999,-9999), //-9999 means to use the center of the rigid body
                    true,false,
                    -0.1, 0.1,
                    SEGMENT_BODY,
                    COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE,
                    "Gfx/Bike/moto_wheel_front.png",
                    "Gfx/Bike/moto_wheel_front_2.png",
                },
                {
                    SEGMENT_BACK_WHEEL,
                    JGTL::Vector3<int>(142,0,BIKE_WIDTH),
                    15.0f,
                    "LineJoint",
                    JGTL::Vector2<int>(-9999,-9999), //-9999 means to use the center of the rigid body
                    true,false,
                    -0.1, 0.1,
                    SEGMENT_BODY,
                    COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE,
                    "Gfx/Bike/moto_wheel_rear.png",
                    "Gfx/Bike/moto_wheel_rear_2.png",
                },
            };

            typeRigidBodyMap.clear();
            filter.groupIndex = -ID*2 + 1;
            bikeSegments.first = SEGMENT_BODY;
            for(int a=0;a<sizeof(bikeDefinitions)/sizeof(BodyPartDefinition);a++)
            {
                name = SegmentNames[bikeDefinitions[a].type];
                bd.type = b2_dynamicBody;
                bd.angle = namePosAngMap[name].second;
                bd.position = namePosAngMap[name].first;
                rigidBody = world->getBox2DWorld()->CreateBody(&bd);
                rigidBody->SetUserData(this);
                rigidBody->setZWidth(bikeDefinitions[a].size.z*WORLD_PHYSICS_RATIO);
                rigidBody->SetSleepingAllowed(false);
                rigidBody->SetBullet(true);

                typeRigidBodyMap[bikeDefinitions[a].type] = rigidBody;

                if(bikeDefinitions[a].size.y==0)
                {
                    circleShape.m_radius = bikeDefinitions[a].size.x/2*scale*WORLD_PHYSICS_RATIO;
	                fixture = rigidBody->CreateFixture(&circleShape, bikeDefinitions[a].weight / (float(M_PI)*circleShape.m_radius*circleShape.m_radius) );
                }
                else
                {
                    boxArea = b2Vec2(bikeDefinitions[a].size.x*scale*WORLD_PHYSICS_RATIO, bikeDefinitions[a].size.y*scale*WORLD_PHYSICS_RATIO);
                    shape.SetAsBox(boxArea.x/2,boxArea.y/2);
	                fixture = rigidBody->CreateFixture(&shape, bikeDefinitions[a].weight /(boxArea.x*boxArea.y) );
                }
                if(bikeDefinitions[a].collisionCategory==COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE)
                {
	                filter.categoryBits = COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE;
	                filter.maskBits = 0xFFFF & ~(COLLISION_CATEGORY_DRIVER_LIMBS);
                }
                else
                {
	                filter.categoryBits = COLLISION_CATEGORY_DRIVER_LIMBS;
	                filter.maskBits = 0xFFFF & ~(COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE);
                }
                fixture->SetFilterData(filter);

                if(name == string("BackWheel") || name==string("FrontWheel"))
                {
                    //rigidBody->SetAngularDamping(1);
                    fixture->SetFriction(10.0f);
                    fixture->SetRestitution(0.0f);
                }
                else
                {
                    fixture->SetFriction(0.5f);
                    fixture->SetRestitution(0.0f);
                }

                if(bikeDefinitions[a].anchorShift.x==-9999)
                {
	                anchor = rigidBody->GetWorldCenter();
                }
                else
                {
	                anchor = bd.position + b2Vec2(bikeDefinitions[a].anchorShift.x*scale*WORLD_PHYSICS_RATIO,bikeDefinitions[a].anchorShift.y*scale*WORLD_PHYSICS_RATIO);
                }

                if(bikeDefinitions[a].jointTypeName==string(""))
                {
                    joint = NULL;
                }
                else if(bikeDefinitions[a].jointTypeName==string("RevoluteJoint"))
                {
                    jd.collideConnected = false;
                    jd.enableLimit = bikeDefinitions[a].enableLimit;
                    if(bikeDefinitions[a].limitRelativeToParentAngle)
                    {
                        for(int b=0;;b++)
                        {
                            if(bikeDefinitions[b].type==bikeDefinitions[a].parentType)
                            {
                                jd.lowerAngle = namePosAngMap[SegmentNames[bikeDefinitions[b].type]].second + bikeDefinitions[a].lowerLimit;
                                jd.upperAngle = namePosAngMap[SegmentNames[bikeDefinitions[b].type]].second + bikeDefinitions[a].upperLimit;
                                break;
                            }
                        }
                    }
                    else
                    {
                        jd.lowerAngle = bikeDefinitions[a].lowerLimit;
                        jd.upperAngle = bikeDefinitions[a].upperLimit;
                    }
                    for(int b=0;;b++)
                    {
                        if(bikeDefinitions[b].type==bikeDefinitions[a].parentType)
                        {
                            jd.Initialize(typeRigidBodyMap[bikeDefinitions[b].type], rigidBody, anchor);
                            break;
                        }
                    }
	                joint = world->getBox2DWorld()->CreateJoint(&jd);
                }
                else if(bikeDefinitions[a].jointTypeName==string("PrismaticJoint"))
                {
                    prismaticJointDef.collideConnected = false;
                    prismaticJointDef.enableMotor = true;
                    prismaticJointDef.enableLimit = bikeDefinitions[a].enableLimit;
                    prismaticJointDef.lowerTranslation = bikeDefinitions[a].lowerLimit;
                    prismaticJointDef.upperTranslation = bikeDefinitions[a].upperLimit;
                    for(int b=0;;b++)
                    {
                        if(bikeDefinitions[b].type==bikeDefinitions[a].parentType)
                        {
                            axis = b2Vec2(0.0f,1.0f);
		                    axis.Normalize();
                            prismaticJointDef.Initialize(
                                typeRigidBodyMap[bikeDefinitions[b].type], 
                                rigidBody, 
                                rigidBody->GetWorldCenter(),
                                axis
                                );
                            break;
                        }
                    }
	                joint = world->getBox2DWorld()->CreateJoint(&prismaticJointDef);
                }
                else if(bikeDefinitions[a].jointTypeName==string("LineJoint"))
                {
                    lineJointDef.collideConnected = false;
                    lineJointDef.enableMotor = true;
                    lineJointDef.enableLimit = bikeDefinitions[a].enableLimit;
                    lineJointDef.lowerTranslation = bikeDefinitions[a].lowerLimit;
                    lineJointDef.upperTranslation = bikeDefinitions[a].upperLimit;
                    for(int b=0;;b++)
                    {
                        if(bikeDefinitions[b].type==bikeDefinitions[a].parentType)
                        {
                            axis = b2Vec2(0.0f,1.0f);
		                    axis.Normalize();
                            lineJointDef.Initialize(
                                typeRigidBodyMap[bikeDefinitions[b].type], 
                                rigidBody, 
                                rigidBody->GetWorldCenter(),
                                axis
                                );
                            break;
                        }
                    }
	                joint = world->getBox2DWorld()->CreateJoint(&lineJointDef);
                }
                else
                {
                    cout << "ERROR CREATING JOINT\n";
                }

                image = world->getImageFromName(bikeDefinitions[a].imageName);
                sprite = shared_ptr<sf::Sprite>(new sf::Sprite(*image));
                sprite->SetOrigin(image->GetWidth()/2,image->GetHeight()/2);
                sprite->SetScale(scale,scale);
                colorImage = world->getImageFromName(bikeDefinitions[a].colorImageName);
                colorSprite = shared_ptr<sf::Sprite>(new sf::Sprite(*colorImage));
                colorSprite->SetOrigin(image->GetWidth()/2,image->GetHeight()/2);
                colorSprite->SetScale(scale,scale);
                colorSprite->SetColor(colorIDMap[ID%14]);
                shadowSprite = shared_ptr<sf::Sprite>(new sf::Sprite(*sprite));
                shadowSprite->SetColor(sf::Color(0,0,0,50));
                shadowSprite->FlipY(true);
                world->addSprite(sprite,0);
                world->addSprite(shadowSprite,0);
                world->addSprite(colorSprite,0);
                BodySegment segment(
                    bikeDefinitions[a].type,
                    sprite,
                    colorSprite,
                    shadowSprite,
                    rigidBody,
                    bikeDefinitions[a].parentType,
                    joint,
                    JGTL::Vector2<float>(bd.position.x*PHYSICS_WORLD_RATIO,bd.position.y*PHYSICS_WORLD_RATIO),
                    bd.angle
                    );
                segments[bikeDefinitions[a].type] = segment;
            }
            bikeSegments.second = SEGMENT_END;
        }

        //Left side of driver
        drawOrder.push_back(SEGMENT_FOOT_LEFT);
        drawOrder.push_back(SEGMENT_LOWER_LEG_LEFT);
        drawOrder.push_back(SEGMENT_UPPER_LEG_LEFT);
        drawOrder.push_back(SEGMENT_UPPER_ARM_LEFT);
        drawOrder.push_back(SEGMENT_LOWER_ARM_LEFT);

        //Bike
        drawOrder.push_back(SEGMENT_BACK_WHEEL);
        drawOrder.push_back(SEGMENT_FRONT_WHEEL);
        drawOrder.push_back(SEGMENT_BODY);
        //drawOrder.push_back(getSegmentIndex("BackShaft"));
        //drawOrder.push_back(getSegmentIndex("FrontShaft"));

        //Driver center
        drawOrder.push_back(SEGMENT_CHEST);
        drawOrder.push_back(SEGMENT_HEAD);

        //Right side of driver
        drawOrder.push_back(SEGMENT_FOOT_RIGHT);
        drawOrder.push_back(SEGMENT_LOWER_LEG_RIGHT);
        drawOrder.push_back(SEGMENT_UPPER_LEG_RIGHT);
        drawOrder.push_back(SEGMENT_UPPER_ARM_RIGHT);
        drawOrder.push_back(SEGMENT_LOWER_ARM_RIGHT);

		// Hexagon character
		{
			b2BodyDef bd;
			bd.position.Set(0,0);
			bd.type = b2_dynamicBody;
			bd.fixedRotation = true;
			bd.allowSleep = false;

            characterBody = world->getBox2DWorld()->CreateBody(&bd);
            characterBody->SetUserData(this);
            characterBody->setZWidth(BIKE_WIDTH*WORLD_PHYSICS_RATIO);

			b2PolygonShape shape;
            /*
			float32 angle = 0.0f;
			float32 delta = b2_pi / 3.0f;
			b2Vec2 vertices[6];
			for (int32 i = 0; i < 6; ++i)
			{
				vertices[i].Set(1.5f * cosf(angle), 1.0f * sinf(angle) - 1.0f);
				angle += delta;
			}

			shape.Set(vertices, 6);
            */

            shape.SetAsBox(2.0f*scale,2.0f*scale,b2Vec2(0,-2.0f*scale),0);

			b2FixtureDef fd;
			fd.shape = &shape;
			fd.density = 20.0f;
            fd.friction = 0.99f;
			characterBody->CreateFixture(&fd);
		}

		break;
	}
	
    setRagdollMode(0);
}

TankVehicle::~TankVehicle()
{
    soundLoopMap.erase(soundLoopMap.find(string("Engine_")+JGTL::toString(ID)));
    SPK_Destroy(dirtSystem);
    SPK_Destroy(engineSystem);
}

void TankVehicle::setPosition(JGTL::Vector3<int> newPos)
{
    if(ragdollMode)
    {
        cout << "WARNING: TRIED TO SET POSITION WHILE RAGDOLL\n";
        return;
    }

    wrapScreenPosition(this,newPos);

    for(int a=0;a<SEGMENT_END;a++)
    {
        segments[a].rigidBody->SetTransform(
            WORLD_PHYSICS_RATIO*b2Vec2(newPos.x+segments[a].position.x,newPos.y+segments[a].position.y),
            segments[a].angle
            );
        segments[a].rigidBody->setZPosition( (newPos.z-(BIKE_WIDTH/2.0f))*WORLD_PHYSICS_RATIO);
    }

    characterBody->setZPosition((newPos.z-(BIKE_WIDTH/2.0f))*WORLD_PHYSICS_RATIO);
    characterBody->SetTransform(
            WORLD_PHYSICS_RATIO*b2Vec2(newPos.x,newPos.y),
            0
            );

    position = newPos;
}

void TankVehicle::setZPosition(int newZ)
{
    if(ragdollMode)
    {
        for(int a=bikeSegments.first;a<bikeSegments.second;a++)
        {
            segments[a].rigidBody->setZPosition( (newZ-BIKE_WIDTH/2.0f)*WORLD_PHYSICS_RATIO);
        }
        segments[SEGMENT_HEAD].rigidBody->setZPosition((newZ-BIKE_WIDTH/2.0f)*WORLD_PHYSICS_RATIO);
    }
    else
    {
        for(int a=0;a<(int)SEGMENT_END;a++)
        {
            segments[a].rigidBody->setZPosition((newZ-BIKE_WIDTH/2.0f)*WORLD_PHYSICS_RATIO);
        }
    }

    characterBody->setZPosition((newZ-BIKE_WIDTH/2.0f)*WORLD_PHYSICS_RATIO);

    position.z = newZ;
}


/// Callback class for AABB queries.
/// See b2World::Query
class GetCollidingShapesWithZ : public b2QueryCallback
{
public:
    b2Body *sourceBody;
    vector<b2Fixture*> collidingFixtures;

    GetCollidingShapesWithZ(b2Body *_sourceBody)
        :
    sourceBody(_sourceBody)
    {
    }

    virtual ~GetCollidingShapesWithZ() {}

    /// Called for each fixture found in the query AABB.
    /// @return false to terminate the query.
    virtual bool ReportFixture(b2Fixture* fixture)
    {
        //JJG: Checking 2.5th dimension
        if(
            fixture->GetBody()->GetUserData() && 
            fixture->GetBody()->GetUserData()==sourceBody->GetUserData()
            )
        {
        }
        else if(
            fixture->GetBody()->getZPosition()+fixture->GetBody()->getZWidth()<sourceBody->getZPosition() ||
            fixture->GetBody()->getZPosition()>sourceBody->getZPosition()+sourceBody->getZWidth()
            )
        {
            //cout << "GOT COLLISION BUT Z WAS NOT OVERLAPPING\n";
        }
        else
        {
            collidingFixtures.push_back(fixture);
        }
        return true;
    }
};

bool TankVehicle::update(int timeElapsed_ms)
{
    if((ragdollMode&RAGDOLL_DRIVER)>0 && (ragdollMode&RAGDOLL_BIKE)==0)
    {
        cout << "ERROR IN RAGDOLL SETUP!\n";
        exit(1);
    }

    shared_ptr<StaticObstacle> obs = world->getObstacleAtLocation(JGTL::Range<int>(position.x-50,position.x+50),position.z/100);
    speed = 50;
    if(obs)
    {
        if(obs->definition->name==string("WaterHazard"))
        {
            speed /= 5;
        }
    }

    if((ragdollMode&RAGDOLL_DRIVER)>0 && (ragdollMode&RAGDOLL_BIKE)>0)
    {
        timeInDriverRagdoll+=timeElapsed_ms;

        if(timeInDriverRagdoll>=2000+ID*2)
        {
            //Shift to another lane
            setRagdollMode(0);
            if(world->gameMode != GAME_MODE_PRACTICE)
            {
                position.z = (((position.z+100)/100)%5)*100+50;
                position.x += 200;
            }
            else
            {
                position.x -= 1000;
            }
            position.y = world->getTrackHeight(position.x)-200;
            setPosition(position);
            while(world->hasOtherBike(position,ID,true))
            {
                position.x += 200;
                position.y = world->getTrackHeight(position.x)-200;
                setPosition(position);
            }
            setRagdollMode(RAGDOLL_BIKE);
        }
    }

    if(ragdollMode==RAGDOLL_BIKE && useAI==false)
    {
        switch(userGasOrBreak)
        {
        case -1:
            applyBrakeReverse();
            break;
        case 0:
            releaseGas();
            break;
        case 1:
            applyGas();
            break;
        }
        switch(userJets)
        {
        case -1:
            spinBodyLeft();
            break;
        case 0:
            break;
        case 1:
            spinBodyRight();
            break;
        }
    }


    b2LineJoint *joint = (b2LineJoint*)getSegment(SEGMENT_BACK_WHEEL)->joint;
    //joint->SetMaxMotorForce(fabsf((joint->GetJointTranslation() * 100) + (joint->GetJointSpeed() * 10))); // 100 is the spring constant, 10 is the damping constant.
    joint->SetMaxMotorForce(fabsf(1000.0 * fabsf(joint->GetJointTranslation()-0.05) / (joint->GetUpperLimit()-joint->GetLowerLimit())));
    //joint->SetMotorSpeed(joint->GetJointTranslation() > 0 ? 10000 : -10000); // Arbitrary humongous number. 
    joint->SetMotorSpeed( -2 * min(0.0,joint->GetJointTranslation()-0.05) );

    joint = (b2LineJoint*)getSegment(SEGMENT_FRONT_WHEEL)->joint;
    //cout << joint->GetJointTranslation() << (joint->GetUpperLimit()-joint->GetLowerLimit()) << endl;
    //joint->SetMaxMotorForce(fabsf((joint->GetJointTranslation() * 100) + (joint->GetJointSpeed() * 10))); // 100 is the spring constant, 10 is the damping constant.
    joint->SetMaxMotorForce(fabsf(1000.0 * fabsf(joint->GetJointTranslation()-0.05) / (joint->GetUpperLimit()-joint->GetLowerLimit())));
    //joint->SetMotorSpeed(joint->GetJointTranslation() > 0 ? 10000 : -10000); // Arbitrary humongous number. 
    joint->SetMotorSpeed( -2 * min(0.0,joint->GetJointTranslation()-0.05) );

    if(ragdollMode==RAGDOLL_BIKE)
    {
        if(isFrontTireOnGround() || isBackTireOnGround())
        {
            if(lastFrameInAir && hangTime>=1000)
            {
                float landAngle = segments[SEGMENT_BODY].rigidBody->GetAngle();
                while(landAngle<-M_PI) landAngle += 2*M_PI;
                while(landAngle> M_PI) landAngle -= 2*M_PI;
                landAngleOffset = max(landAngleOffset,fabsf(landAngle-world->getTrackAngle(position.x)));
                //cout << "LAND ANGLE OFFSET: " << landAngleOffset << endl;
            }
        }

        if(isFrontTireOnGround() && isBackTireOnGround())
        {
            float angleOnLand = segments[SEGMENT_BODY].rigidBody->GetAngle();

            if(inStunt())
            {
                //Wipeout!
                wipeout();
            }
            else
            {
                if(hangTime>=0)
                {
                    if((angleOnLand-angleOnTakeoff)<=-M_PI*3.0f/2.0f)
                    {
                        specialCounts[SPECIAL_BACKFLIP]++;
                        boostMeter = min(BOOST_METER_NEEDED*3/2,boostMeter+300);
                    }
                    if((angleOnLand-angleOnTakeoff)>=M_PI*3.0f/2.0f)
                    {
                        specialCounts[SPECIAL_FRONTFLIP]++;
                        boostMeter = min(BOOST_METER_NEEDED*3/2,boostMeter+300);
                    }

                    if(hangTime>=2500 && landAngleOffset<M_PI_4)
                    {
                        boostMeter = min(BOOST_METER_NEEDED*3/2,boostMeter+600);
                        if(ID==world->playerBikeIndex+1)
                            world->postSprite(world->awesomeJump);
                    }
                    else if(hangTime>=1500 && landAngleOffset<M_PI_4)
                    {
                        boostMeter = min(BOOST_METER_NEEDED*3/2,boostMeter+300);
                        if(ID==world->playerBikeIndex+1)
                            world->postSprite(world->goodJump);
                    }
                    else if(hangTime>=1000 && landAngleOffset>M_PI_4)
                    {
                        if(ID==world->playerBikeIndex+1)
                            world->postSprite(world->badJump);
                    }
                }
            }
            hangTime=0;
            angleOnTakeoff = angleOnLand;

            lastFrameInAir=false;
            landAngleOffset=0;
        }
        else if(isFrontTireOnGround() || isBackTireOnGround())
        {
            if(inStunt())
            {
                //Wipeout!
                wipeout();
            }

            lastFrameInAir=false;
        }
        else
        {
            if(hangTime>=0)
            {
                if(hangTime==0)
                {
                    angleOnTakeoff = segments[SEGMENT_BODY].rigidBody->GetAngle();
                }
                hangTime += timeElapsed_ms;
                lastFrameInAir=true;
            }
        }


        if(isFrontTireOnGround() || isBackTireOnGround())
        {
            int prevLane = (position.z-50)/100;
            if(userLaneDelta)
            {
                laneDelta = userLaneDelta;
            }
            if(position.z>50 && (position.z>450 || laneDelta<0))
            {
                b2AABB aabb;
                aabb.lowerBound = getSegment(SEGMENT_BODY)->rigidBody->GetWorldCenter()-b2Vec2(0.1f*getScale(), 0.1f*getScale());
                aabb.upperBound = getSegment(SEGMENT_BODY)->rigidBody->GetWorldCenter()+b2Vec2(0.1f*getScale(), 0.1f*getScale());

                GetCollidingShapesWithZ cb_before(getSegment(SEGMENT_BODY)->rigidBody);
                world->getBox2DWorld()->QueryAABB(&cb_before,aabb);

                if(world->hasOtherBike(position-JGTL::Vector3<int>(0,0,10),ID,false)==false)
                {
                    setZPosition(getPosition().z-10);

                    int newLane = (position.z-50)/100;

                    if(newLane != prevLane)
                    {
                        b2Fixture* f = getCharacterBody()->GetFixtureList();

                        GetCollidingShapesWithZ cb(getSegment(SEGMENT_BODY)->rigidBody);

                        world->getBox2DWorld()->QueryAABB(&cb,aabb);

                        if(cb_before.collidingFixtures.size()<cb.collidingFixtures.size())
                        {
                            setZPosition(getPosition().z+10);
                        }
                    }
                }

            }
            else if(position.z<450 && (position.z<50 || laneDelta>0))
            {
                b2AABB aabb;
                aabb.lowerBound = getSegment(SEGMENT_BODY)->rigidBody->GetWorldCenter()-b2Vec2(0.1f*getScale(), 0.1f*getScale());
                aabb.upperBound = getSegment(SEGMENT_BODY)->rigidBody->GetWorldCenter()+b2Vec2(0.1f*getScale(), 0.1f*getScale());

                GetCollidingShapesWithZ cb_before(getSegment(SEGMENT_BODY)->rigidBody);
                world->getBox2DWorld()->QueryAABB(&cb_before,aabb);

                if(world->hasOtherBike(position+JGTL::Vector3<int>(0,0,10),ID,false)==false)
                {
                    setZPosition(getPosition().z+10);

                    int newLane = (position.z-50)/100;

                    if(newLane != prevLane)
                    {
                        b2Fixture* f = getCharacterBody()->GetFixtureList();

                        GetCollidingShapesWithZ cb(getSegment(SEGMENT_BODY)->rigidBody);

                        world->getBox2DWorld()->QueryAABB(&cb,aabb);

                        if(cb_before.collidingFixtures.size()<cb.collidingFixtures.size())
                        {
                            setZPosition(getPosition().z-10);
                        }
                    }
                }
            }
            int curLane = (position.z-50)/100;

            //cout << prevLane << " -> " << curLane << endl;

            if(prevLane != curLane)
            {
                laneDelta=0;
            }
        }
        else if(isBackTireOnGround()==false && isFrontTireOnGround()==false)
        {
            //Accumulate boost while flying in bike mode without boost turned on
            boostMeter = min(BOOST_METER_NEEDED*3/2,boostMeter+timeElapsed_ms/4);
        }

        segments[SEGMENT_HEAD].rigidBody->SetLinearVelocity(b2Vec2(0,0));
        segments[SEGMENT_HEAD].rigidBody->SetAngularVelocity(0);

        if(useAI)
        {
            float testAngle = getSegment(SEGMENT_BODY)->angle;

            while(testAngle<(-M_PI))
            {
                testAngle += M_PI*2;
            }
            while(testAngle>(M_PI))
            {
                testAngle -= M_PI*2;
            }

            if(getSegment(SEGMENT_BODY)->rigidBody->GetLinearVelocity().LengthSquared()<1)
            {
                timeSinceMoved += timeElapsed_ms;
                if(timeSinceMoved>2000)
                {
                    wipeout();
                    timeSinceMoved=0;
                }
            }
            else
            {
                timeSinceMoved=0;
            }

            if(
                getSegment(SEGMENT_BODY)->rigidBody->GetLinearVelocity().x<0 && 
                int(world->getTrackAngle(position.x)*180.0/M_PI)>15
                )
            {
                userGasOrBreak=-1;
                applyBrakeReverse();
            }
            else
            {
                userGasOrBreak=1;
                applyGas();
            }

            if(isBackTireOnGround()==true || isFrontTireOnGround()==true)
            {
                commitToBackflip=false;

                if(world->tick%(20)==0)
                {
                    if(userLaneDelta>0)
                    {
                        world->addEvent(CHANGE_LANE_UP,ID-1);
                    }
                    else if(userLaneDelta<0)
                    {
                        world->addEvent(CHANGE_LANE_DOWN,ID-1);
                    }
                    else
                    {
                        if(ID%2==0)
                        {
                            if(world->tick%(120+ID*20)==0)
                                world->addEvent(CHANGE_LANE_UP,ID-1);
                            else if(world->tick%(60+ID*20)==0)
                                world->addEvent(CHANGE_LANE_DOWN,ID-1);
                        }
                        else
                        {
                            if(world->tick%(120+ID*20)==0)
                                world->addEvent(CHANGE_LANE_DOWN,ID-1);
                            else if(world->tick%(60+ID*20)==0)
                                world->addEvent(CHANGE_LANE_UP,ID-1);
                        }
                    }
                }
            }

            if(isBackTireOnGround()==false && isFrontTireOnGround()==false)
            {
                //cout << "HEIGHT:\t" << (world->getTrackHeight(position.x) - position.y) << '\t';
                //cout << "UPWARD:\t" << getSegment(SEGMENT_BODY)->rigidBody->GetLinearVelocity().y << '\t';
                //cout << "TEST ANGLE:\t" << testAngle << endl;

                if( 
                    world->getTrackHeight(position.x) - position.y > 10 &&
                    getSegment(SEGMENT_BODY)->rigidBody->GetLinearVelocity().y < -3
                    )
                {
                    commitToBackflip=true;
                }
                
                if(commitToBackflip)
                {
                    if(testAngle>0.5)
                    {
                        //finished with backflip
                        commitToBackflip=false;
                        spinBodyRight();
                    }
                    else
                    {
                        //Go for backflip
                        spinBodyLeft();
                    }
                }
                else
                {
                    if(testAngle>0.5)
                    {
                        spinBodyLeft();
                    }
                    else if(testAngle<-0.5)
                    {
                        spinBodyRight();
                    }
                }
            }
            else if(isBackTireOnGround()==true && isFrontTireOnGround()==false)
            {
                if(testAngle<-0.5)
                {
                    spinBodyRight();
                }
            }
            else if(isBackTireOnGround()==true && isFrontTireOnGround()==true)
            {
                if(boostMeter>=100)
                {
                    enableBoost();
                }
            }
        }
    }

    if(ragdollMode==RAGDOLL_BIKE && stuntAnimationFrame>=0)
    {
        stuntAnimationFrame = stuntAnimationFrame+1;
        int scaledAnimationFrame = int(stuntAnimationFrame/1.5);
        if(scaledAnimationFrame==stuntAnimation.size())
        {
            //Done with stunt
            stuntAnimationFrame=-1;
            for(int a=driverSegments.first;a<driverSegments.second;a++)
            {
                segments[a].defaultPosition = basePose[segments[a].type].first;
                segments[a].defaultAngle = basePose[segments[a].type].second;
            }
            boostMeter = min(BOOST_METER_NEEDED*3/2,boostMeter+1500);
            specialCounts[SPECIAL_STUNT]++;
        }
        else
        {
            for(int a=driverSegments.first;a<driverSegments.second;a++)
            {
                segments[a].defaultPosition = stuntAnimation[scaledAnimationFrame][segments[a].type].first;
                segments[a].defaultAngle = stuntAnimation[scaledAnimationFrame][segments[a].type].second;
            }
        }
    }
    else
    {
        for(int a=driverSegments.first;a<driverSegments.second;a++)
        {
            segments[a].defaultPosition = basePose[segments[a].type].first;
            segments[a].defaultAngle = basePose[segments[a].type].second;
        }
    }

    if(inBoost)
    {
        if(boostMeter<timeElapsed_ms)
        {
            inBoost=false;
            boostMeter=0;
        }
        else
        {
            boostMeter -= timeElapsed_ms;
        }
    }

    if(ragdollMode&RAGDOLL_BIKE)
    {
#if ENABLE_ENGINE_SOUND
        if(true)
        {
            float angvel = fabsf(segments[SEGMENT_BACK_WHEEL].rigidBody->GetAngularVelocity());
            angleSpeedFiltered.potentialValue = angvel;
            angleSpeedFiltered.update(timeElapsed_ms);
            float vel = angleSpeedFiltered.actualValue/2.5;
            //float vel = segments[bikeSegments.first].rigidBody->GetLinearVelocity().Length();
            //float vel = fabsf(segments[SEGMENT_BACK_WHEEL].rigidBody->GetAngularVelocity())/10.0;
            soundLoopMap[string("Engine_")+JGTL::toString(ID)].SetPitch(vel/15.0f);
            soundLoopMap[string("Engine_")+JGTL::toString(ID)].SetVolume(min(vel,10.0f)/20.0f*100.0f);
        }
        else
        {
            /*
            audio->soundUpdate(
                soundLoopMap[string("Engine_")+JGTL::toString(ID)],
                0.1f,
                0.1f,
                0.0f,
                0.1f
                );
                */
        }
        soundLoopMap[string("Engine_")+JGTL::toString(ID)].SetPosition(position.x/100.0f,0.0f,0.0f);
#endif

        b2Vec2 characterCenter(0,-1e10);

        b2Vec2 segpos = segments[bikeSegments.first].rigidBody->GetPosition();
        if(segpos.x > WORLD_PHYSICS_RATIO*(TRACK_LENGTH-800))
        {
            for(int a=bikeSegments.first;a<bikeSegments.second;a++)
            {
                b2Vec2 lsegpos = segments[a].rigidBody->GetPosition();
                lsegpos.x -= WORLD_PHYSICS_RATIO*TRACK_LENGTH;
                segments[a].rigidBody->SetTransform(
                    lsegpos,
                    segments[a].rigidBody->GetAngle()
                    );
            }
            lap++;
            if(lap==world->numLaps && finishTime==0)
            {
                finishTime = world->tick;
            }
        }
        else if(segpos.x<WORLD_PHYSICS_RATIO*(-2000+800))
        {
            for(int a=bikeSegments.first;a<bikeSegments.second;a++)
            {
                b2Vec2 lsegpos = segments[a].rigidBody->GetPosition();
                lsegpos.x += WORLD_PHYSICS_RATIO*TRACK_LENGTH;
                segments[a].rigidBody->SetTransform(
                    lsegpos,
                    segments[a].rigidBody->GetAngle()
                    );
            }
            lap--;
        }

        characterCenter = segments[bikeSegments.first].rigidBody->GetPosition();

#if 0
        //Just average the x and min the y CoM of each segment, it's a rough estimate
        for(int a=0;a<(int)SEGMENT_END;a++)
        {
            characterCenter.x = characterCenter.x + segments[a].rigidBody->GetPosition().x;
            characterCenter.y = b2Max(
                characterCenter.y,
                segments[a].rigidBody->GetFixtureList()[0].GetAABB(0).lowerBound.y
                );
            characterCenter.y = b2Max(
                characterCenter.y,
                segments[a].rigidBody->GetFixtureList()[0].GetAABB(0).upperBound.y
                );
        }

        characterCenter.x = (1.0f/SEGMENT_END) * characterCenter.x;
#endif

        position.x = (int)(characterCenter.x*PHYSICS_WORLD_RATIO) - segments[bikeSegments.first].defaultPosition.x;
	    position.y = (int)(characterCenter.y*PHYSICS_WORLD_RATIO) - segments[bikeSegments.first].defaultPosition.y;

        characterBody->setZPosition( (position.z-BIKE_WIDTH/2.0f)*WORLD_PHYSICS_RATIO);
        characterBody->SetTransform(
                b2Vec2(position.x*WORLD_PHYSICS_RATIO,position.y*WORLD_PHYSICS_RATIO),
                0
                );

        if(ragdollMode&RAGDOLL_DRIVER)
        {
            for(int a=0;a<(int)SEGMENT_END;a++)
            {
                b2Vec2 segpos = segments[a].rigidBody->GetPosition();

                segments[a].position.x = segpos.x*PHYSICS_WORLD_RATIO - position.x;
                segments[a].position.y = segpos.y*PHYSICS_WORLD_RATIO - position.y;

                segments[a].angle = segments[a].rigidBody->GetAngle();
	            segments[a].sprite->SetRotation(segments[a].angle*-RAD_TO_DEG);
	            segments[a].colorSprite->SetRotation(segments[a].angle*-RAD_TO_DEG);
	            segments[a].shadowSprite->SetRotation(segments[a].angle*RAD_TO_DEG);
            }
        }
        else
        {
            for(int a=bikeSegments.first;a<(int)bikeSegments.second;a++)
            {
                b2Vec2 segpos = segments[a].rigidBody->GetPosition();

                segments[a].position.x = segpos.x*PHYSICS_WORLD_RATIO - position.x;
                segments[a].position.y = segpos.y*PHYSICS_WORLD_RATIO - position.y;

                segments[a].angle = segments[a].rigidBody->GetAngle();
	            segments[a].sprite->SetRotation(segments[a].angle*-RAD_TO_DEG);
	            segments[a].colorSprite->SetRotation(segments[a].angle*-RAD_TO_DEG);
	            segments[a].shadowSprite->SetRotation(segments[a].angle*RAD_TO_DEG);
            }

            float bikeAngle = segments[bikeSegments.first].angle;
            for(int a=driverSegments.first;a<driverSegments.second;a++)
            {
                segments[a].position = (segments[a].defaultPosition - segments[bikeSegments.first].defaultPosition).rotateCopy(bikeAngle) + segments[bikeSegments.first].defaultPosition;

                segments[a].angle = bikeAngle + segments[a].defaultAngle;
                segments[a].sprite->SetRotation(segments[a].angle*-RAD_TO_DEG);
                segments[a].colorSprite->SetRotation(segments[a].angle*-RAD_TO_DEG);
                segments[a].shadowSprite->SetRotation(segments[a].angle*RAD_TO_DEG);

                if(a == SEGMENT_HEAD)
                {
                    //JJG: Moved everything but the head to setRagdollMode 
                    //so it wasn't being done every frame
                    segments[a].rigidBody->SetTransform(
                        WORLD_PHYSICS_RATIO*b2Vec2(
                        position.x+segments[a].position.x,
                        position.y+segments[a].position.y
                        ),
                        segments[a].angle
                        );
                }
            }
        }
    }
    else
    {
        //If the bike isn't ragdoll, the driver must not be as well by assumption
        soundLoopMap[string("Engine_")+JGTL::toString(ID)].SetVolume(0);

        setPosition(
            JGTL::Vector3<int>(
            //JJG: Ignore the physics model's horizontal position because there's issues with friction
            //and stuff like that
            position.x,
            //(int)(characterBody->GetPosition().x*PHYSICS_WORLD_RATIO),
            (int)(characterBody->GetPosition().y*PHYSICS_WORLD_RATIO),
            position.z
            )
            );
        for(int a=0;a<(int)SEGMENT_END;a++)
        {
            segments[a].sprite->SetRotation(segments[a].angle*-RAD_TO_DEG);
            segments[a].colorSprite->SetRotation(segments[a].angle*-RAD_TO_DEG);
            segments[a].shadowSprite->SetRotation(segments[a].angle*RAD_TO_DEG);
        }
    }

    if(ignoreParticles==false)
    {
	    // Updates the particle systems
        dirtSystem->update(timeElapsed_ms * 0.001f);
        engineSystem->update(timeElapsed_ms * 0.001f);
    }

    return true;
}

void TankVehicle::updateSprites()
{
    if(useAI)
    {
        nameSFML.SetString(JGTL::toString(racePosition)+string(" - ")+name);
    }
    else
    {
        nameSFML.SetString(JGTL::toString(position.x) + string(" - ") + JGTL::toString(racePosition)+string(" ")+name);
    }
    nameSFML.SetPosition(
        segments[SEGMENT_HEAD].position.x+position.x-nameSFML.GetCharacterPos(string(nameSFML.GetString()).length()/2).x,
        segments[SEGMENT_HEAD].position.y+position.y + position.z/2 - 50
        );

    //Update shadows
    for(int b=0;b<(int)drawOrder.size();b++)
    {
        int a = drawOrder[b];

        {
            JGTL::Vector2<float> shadowXPos(
                segments[a].position.x+position.x,
                0
                );

	        segments[a].shadowSprite->SetPosition(
                segments[a].position.x + position.x, 
                /*2* */world->getTrackHeight(segments[a].position.x + position.x) - (segments[a].position.y /*+ position.y*/) + position.z/2 - 15
                );
            world->updateSprite(segments[a].shadowSprite,0);
            //app->Draw(*(segments[a].shadowSprite));
        }

    }

    //Update main sprites
    for(int b=0;b<(int)drawOrder.size();b++)
    {
        int a = drawOrder[b];

        {
            //Draw based on position
            segments[a].sprite->SetPosition(
                segments[a].position.x+position.x, 
                segments[a].position.y+position.y + position.z/2
                );
            world->updateSprite(segments[a].sprite, position.z*10000 + b*10 );
            segments[a].colorSprite->SetPosition(
                segments[a].position.x+position.x, 
                segments[a].position.y+position.y + position.z/2
                );
            world->updateSprite(segments[a].colorSprite, position.z*10000 + b*10 + 1 );
            //app->Draw(*(segments[a].sprite));
        }
    }

    switch(position.z/100)
    {
    case 0:
        segments[SEGMENT_BACK_WHEEL].sprite->SetColor(sf::Color(255,0,0));
        segments[SEGMENT_FRONT_WHEEL].sprite->SetColor(sf::Color(255,0,0));
        break;
    case 1:
        segments[SEGMENT_BACK_WHEEL].sprite->SetColor(sf::Color(0,255,0));
        segments[SEGMENT_FRONT_WHEEL].sprite->SetColor(sf::Color(0,255,0));
        break;
    case 2:
        segments[SEGMENT_BACK_WHEEL].sprite->SetColor(sf::Color(0,0,255));
        segments[SEGMENT_FRONT_WHEEL].sprite->SetColor(sf::Color(0,0,255));
        break;
    case 3:
        segments[SEGMENT_BACK_WHEEL].sprite->SetColor(sf::Color(255,255,0));
        segments[SEGMENT_FRONT_WHEEL].sprite->SetColor(sf::Color(255,255,0));
        break;
    case 4:
        segments[SEGMENT_BACK_WHEEL].sprite->SetColor(sf::Color(255,0,255));
        segments[SEGMENT_FRONT_WHEEL].sprite->SetColor(sf::Color(255,0,255));
        break;
    case 5:
        segments[SEGMENT_BACK_WHEEL].sprite->SetColor(sf::Color(0,255,255));
        segments[SEGMENT_FRONT_WHEEL].sprite->SetColor(sf::Color(0,255,255));
        break;
    default:
        segments[SEGMENT_BACK_WHEEL].sprite->SetColor(sf::Color(255,255,255));
        segments[SEGMENT_FRONT_WHEEL].sprite->SetColor(sf::Color(255,255,255));
        break;
    }

    //Guilty until proven innocent
    dirtSystem->getGroup(0)->getEmitter(0)->setActive(false);
    engineSystem->getGroup(0)->getEmitter(0)->setActive(false);

    //Check if innocent
    if(ignoreParticles==false)
    {
        if(
            isBackTireOnGround() && 
            userGasOrBreak>0 &&
            fabsf(segments[SEGMENT_BODY].rigidBody->GetLinearVelocity().x)<7.5
            )
        {
            dirtSystem->getGroup(0)->getEmitter(0)->setActive(true);
            dirtSystem->getGroup(0)->getEmitter(0)->getZone()->setPosition(
                SPK::Vector3D(
                    segments[SEGMENT_BACK_WHEEL].rigidBody->GetPosition().x*PHYSICS_WORLD_RATIO,
                    segments[SEGMENT_BACK_WHEEL].rigidBody->GetPosition().y*PHYSICS_WORLD_RATIO + 15 + position.z/2.0f,
                    position.z
                    )
                );
        }
        engineSystem->getGroup(0)->getEmitter(0)->setActive(true);
        JGTL::Vector2<float> engineWorldPosition(
            segments[SEGMENT_BODY].position.x+position.x, 
            segments[SEGMENT_BODY].position.y+position.y + position.z/2
            //segments[SEGMENT_BODY].rigidBody->GetPosition().x*PHYSICS_WORLD_RATIO,
            //segments[SEGMENT_BODY].rigidBody->GetPosition().y*PHYSICS_WORLD_RATIO
            );
        engineWorldPosition += JGTL::Vector2<float>(-30,-5).rotateCopy(segments[SEGMENT_BODY].rigidBody->GetAngle());

        engineSystem->getGroup(0)->getEmitter(0)->getZone()->setPosition(
            SPK::Vector3D(
            engineWorldPosition.x,
            engineWorldPosition.y,
            position.z
            )
        );
    }

}

void TankVehicle::setRagdollMode(int _ragdollMode)
{
    bool turningOffRagdoll=false;
    if(ragdollMode && !_ragdollMode)
    {
        turningOffRagdoll=true;
        hangTime=-10000;
    }
    else if(ragdollMode==RAGDOLL_BIKE && _ragdollMode==(RAGDOLL_BIKE|RAGDOLL_DRIVER))
    {
        //Turning on driver ragdoll
        for(int a=driverSegments.first;a<driverSegments.second;a++)
        {
            segments[a].rigidBody->SetTransform(
                WORLD_PHYSICS_RATIO*b2Vec2(
                position.x+segments[a].position.x,
                position.y+segments[a].position.y
                ),
                segments[a].angle
                );
            segments[a].rigidBody->setZPosition( (position.z-BIKE_WIDTH/2.0f)*WORLD_PHYSICS_RATIO);
        }
    }

    ragdollMode = _ragdollMode;
    if(ragdollMode&RAGDOLL_BIKE)
    {
        characterBody->SetActive(false);
        if(ragdollMode&RAGDOLL_DRIVER)
        {
            timeInDriverRagdoll = 0;

            for(int a=0;a<getNumSegments();a++)
            {
                segments[a].rigidBody->SetActive(true);
                segments[a].rigidBody->SetLinearVelocity(getSegment(SEGMENT_BODY)->rigidBody->GetLinearVelocity());
                segments[a].rigidBody->SetAngularVelocity(getSegment(SEGMENT_BODY)->rigidBody->GetAngularVelocity());
            }

            for(int a=driverSegments.first;a<driverSegments.second;a++)
            {
                b2Filter filt = segments[a].rigidBody->GetFixtureList()->GetFilterData();
                filt.groupIndex = -ID*2;
                segments[a].rigidBody->GetFixtureList()->SetFilterData(filt);
            }

            for(int a=bikeSegments.first;a<bikeSegments.second;a++)
            {
                b2Filter filt = segments[a].rigidBody->GetFixtureList()->GetFilterData();
                filt.groupIndex = -ID*2+1;
                segments[a].rigidBody->GetFixtureList()->SetFilterData(filt);
            }
        }
        else
        {
            for(int a=0;a<getNumSegments();a++)
            {
                segments[a].rigidBody->SetActive(false);
            }

            for(int a=driverSegments.first;a<driverSegments.second;a++)
            {
                b2Filter filt = segments[a].rigidBody->GetFixtureList()->GetFilterData();
                filt.groupIndex = -ID*2;
                segments[a].rigidBody->GetFixtureList()->SetFilterData(filt);
            }

            for(int a=bikeSegments.first;a<bikeSegments.second;a++)
            {
                segments[a].rigidBody->SetActive(true);
                b2Filter filt = segments[a].rigidBody->GetFixtureList()->GetFilterData();
                filt.groupIndex = -ID*2;
                segments[a].rigidBody->GetFixtureList()->SetFilterData(filt);
            }
        }
    }
    else
    {
        for(int a=0;a<getNumSegments();a++)
        {
            segments[a].rigidBody->SetLinearVelocity(b2Vec2(0,0));
            segments[a].rigidBody->SetAngularVelocity(0);
            segments[a].rigidBody->SetActive(false);
            segments[a].position = segments[a].defaultPosition;
            segments[a].angle = segments[a].defaultAngle;
        }
        characterBody->SetActive(true);
    }

    //The head is always active since it's what we use to decide on dismount
    getSegment(SEGMENT_HEAD)->rigidBody->SetActive(true);

    if(turningOffRagdoll)
    {
        //When turning off ragdoll mode, we need to set a new position
        setPosition(
            JGTL::Vector3<int>(
            segments[SEGMENT_HEAD].rigidBody->GetPosition().x*PHYSICS_WORLD_RATIO,
            world->getTrackHeight(position.x)-200,
            position.z
            )
            );
    }
}

void TankVehicle::setMotorSpeed(float newSpeed,bool enable)
{
    float multiplier = (inBoost>0?1.5:1);

    if(multiplier>1)
    {
        //cout << "BOOSTING!!!\n";
    }

    /*
    ((b2RevoluteJoint*)getSegment(SEGMENT_FRONT_WHEEL)->joint)->SetMotorSpeed(newSpeed*multiplier);
    ((b2RevoluteJoint*)getSegment(SEGMENT_BACK_WHEEL)->joint)->SetMotorSpeed(newSpeed*multiplier);

    if(newSpeed>0)
    {
        ((b2RevoluteJoint*)getSegment(SEGMENT_FRONT_WHEEL)->joint)->SetMaxMotorTorque(200*multiplier);
        ((b2RevoluteJoint*)getSegment(SEGMENT_BACK_WHEEL)->joint)->SetMaxMotorTorque(200*multiplier);
    }
    else
    {
        ((b2RevoluteJoint*)getSegment(SEGMENT_FRONT_WHEEL)->joint)->SetMaxMotorTorque(100*multiplier);
        ((b2RevoluteJoint*)getSegment(SEGMENT_BACK_WHEEL)->joint)->SetMaxMotorTorque(100*multiplier);
    }

    ((b2RevoluteJoint*)getSegment(SEGMENT_FRONT_WHEEL)->joint)->EnableMotor(enable);
    ((b2RevoluteJoint*)getSegment(SEGMENT_BACK_WHEEL)->joint)->EnableMotor(enable);
    */

    float currentRPM = getSegment(SEGMENT_BACK_WHEEL)->rigidBody->GetAngularVelocity();
    if(fabsf(newSpeed)<5)
    {
        if(isBackTireOnGround())
        {
            //Slow down if no gas applied
            getSegment(SEGMENT_BACK_WHEEL)->rigidBody->ApplyTorque(-currentRPM);
        }
        return;
    }

    newSpeed *= multiplier;

    if(newSpeed>0 && currentRPM>-5)
    {
        //getSegment(SEGMENT_BACK_WHEEL)->rigidBody->SetAngularVelocity(newSpeed-getSegment(SEGMENT_BACK_WHEEL)->rigidBody->GetAngularVelocity());
        //getSegment(SEGMENT_FRONT_WHEEL)->rigidBody->SetAngularVelocity(newSpeed-getSegment(SEGMENT_FRONT_WHEEL)->rigidBody->GetAngularVelocity());
        //
        if(currentRPM<newSpeed)
        {
            getSegment(SEGMENT_BACK_WHEEL)->rigidBody->ApplyTorque(newSpeed*200/60.0f);
        }
        else
        {
            //Brakes
            getSegment(SEGMENT_BACK_WHEEL)->rigidBody->SetAngularVelocity(0);
        }

        if(getSegment(SEGMENT_FRONT_WHEEL)->rigidBody->GetAngularVelocity()<newSpeed)
        {
            //getSegment(SEGMENT_FRONT_WHEEL)->rigidBody->ApplyTorque(newSpeed*100/60.0f);
        }
        //
    }
    else if(newSpeed<0 && currentRPM<5)
    {
        if(currentRPM>newSpeed)
        {
            getSegment(SEGMENT_BACK_WHEEL)->rigidBody->ApplyTorque(newSpeed*100/60.0f);
        }
        else
        {
            //Brakes
            getSegment(SEGMENT_BACK_WHEEL)->rigidBody->SetAngularVelocity(0);
        }

        if(getSegment(SEGMENT_FRONT_WHEEL)->rigidBody->GetAngularVelocity()>newSpeed)
        {
            //getSegment(SEGMENT_FRONT_WHEEL)->rigidBody->ApplyTorque(newSpeed*100/60.0f);
        }
    }
    else
    {
        //Brakes
        getSegment(SEGMENT_BACK_WHEEL)->rigidBody->SetAngularVelocity(0);
        getSegment(SEGMENT_FRONT_WHEEL)->rigidBody->SetAngularVelocity(0);
    }
}

void TankVehicle::wipeout()
{
    stuntAnimationFrame=-1;
    setRagdollMode(RAGDOLL_BIKE|RAGDOLL_DRIVER);
}

void TankVehicle::applyGas()
{
    if(true || isBackTireOnGround())
    {
        JGTL::Vector2<float> p1(position.x-10,world->getTrackHeight(position.x-10));
        JGTL::Vector2<float> p2(position.x+10,world->getTrackHeight(position.x+10));

        p1 = p2-p1;

        float testAngle = getSegment(SEGMENT_BODY)->angle;

        while(testAngle<(-M_PI))
        {
            testAngle += M_PI*2;
        }
        while(testAngle>(M_PI))
        {
            testAngle -= M_PI*2;
        }

        //cout << testAngle << ' ' << p1.getAngle() << endl;

        if(
            false && //JJG: If oyu are levle with ground, speed up, not a big fan of this idea
            fabsf(testAngle-p1.getAngle()) < float(M_PI)/8.0f ||
            fabsf(testAngle + M_PI*2 - p1.getAngle()) < float(M_PI)/8.0f ||
            fabsf(testAngle - (p1.getAngle()+M_PI*2) ) < float(M_PI)/8.0f 
            )
        {
            setMotorSpeed(speed,true);
        }
        else
        {
            setMotorSpeed(speed,true);
        }
    }
    else
    {
        releaseGas();
    }
}

void TankVehicle::applyBrakeReverse()
{
    if(true || isBackTireOnGround())
    {
        setMotorSpeed(-speed,true);
    }
    else
    {
        releaseGas();
    }
}

void TankVehicle::releaseGas()
{
    setMotorSpeed(0,false);
}

void TankVehicle::spinBodyLeft()
{
    if(
        getSegment(SEGMENT_BODY)->rigidBody->GetAngularVelocity() > -M_PI
        )
    {
        getSegment(SEGMENT_BODY)->rigidBody->ApplyAngularImpulse(-5);
    }

}

void TankVehicle::spinBodyRight()
{
    if(
        getSegment(SEGMENT_BODY)->rigidBody->GetAngularVelocity() < M_PI
        )
    {
        getSegment(SEGMENT_BODY)->rigidBody->ApplyAngularImpulse(5);
    }
}

void TankVehicle::saveOrLoadState(unsigned char* &buffer,int &size,bool pack)
{
    if(pack)
    {
        JGTL::packOrUnpackBufferShallow(buffer,size,ragdollMode,pack);
    }
    else
    {
        unsigned char newRagdollMode;
        JGTL::packOrUnpackBufferShallow(buffer,size,newRagdollMode,pack);
        if(ragdollMode != newRagdollMode)
        {
            setRagdollMode(newRagdollMode);
        }
    }
    JGTL::packOrUnpackBufferShallow(buffer,size,userLaneDelta,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,laneDelta,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,lap,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,position,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,boostMeter,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,inBoost,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,stuntAnimationFrame,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,backTireOnGround,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,frontTireOnGround,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,timeInDriverRagdoll,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,useAI,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,commitToBackflip,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,userGasOrBreak,pack);
    JGTL::packOrUnpackBufferShallow(buffer,size,userJets,pack);

    for(int a=0;a<(int)SEGMENT_END;a++)
    {
        JGTL::packOrUnpackBufferShallow(buffer,size,segments[a].position,pack);
        JGTL::packOrUnpackBufferShallow(buffer,size,segments[a].defaultPosition,pack);
        JGTL::packOrUnpackBufferShallow(buffer,size,segments[a].angle,pack);
        JGTL::packOrUnpackBufferShallow(buffer,size,segments[a].defaultAngle,pack);
        
        if(pack)
        {
            b2Vec2 pos = segments[a].rigidBody->GetPosition();
            JGTL::packBufferShallow(buffer,size,pos);
            float ang = segments[a].rigidBody->GetAngle();
            JGTL::packBufferShallow(buffer,size,ang);

            b2Vec2 linearVel = segments[a].rigidBody->GetLinearVelocity();
            JGTL::packBufferShallow(buffer,size,linearVel);
            float angVel = segments[a].rigidBody->GetAngularVelocity();
            JGTL::packBufferShallow(buffer,size,angVel);

            float zPos = segments[a].rigidBody->getZPosition();
            JGTL::packBufferShallow(buffer,size,zPos);
        }
        else
        {
            b2Vec2 pos;
            JGTL::unpackBufferShallow(buffer,size,pos);
            float ang;
            JGTL::unpackBufferShallow(buffer,size,ang);

            segments[a].rigidBody->SetTransform(pos,ang);

            b2Vec2 linearVel;
            JGTL::unpackBufferShallow(buffer,size,linearVel);
            float angVel;
            JGTL::unpackBufferShallow(buffer,size,angVel);

            segments[a].rigidBody->SetLinearVelocity(linearVel);
            segments[a].rigidBody->SetAngularVelocity(angVel);

            float zPos;
            JGTL::unpackBufferShallow(buffer,size,zPos);
            segments[a].rigidBody->setZPosition(zPos);
        }
    }

    if(pack==false)
    {
        updateSprites();
    }
}

void TankVehicle::enableExtraMedia()
{
    if(soundLoopMap[string("Engine_")+JGTL::toString(ID)].GetStatus()!=sf::Sound::Playing)
    {
        soundLoopMap[string("Engine_")+JGTL::toString(ID)].Play();
    }
    ignoreParticles=false;
}

void TankVehicle::disableExtraMedia()
{
    if(soundLoopMap[string("Engine_")+JGTL::toString(ID)].GetStatus()==sf::Sound::Playing)
    {
        soundLoopMap[string("Engine_")+JGTL::toString(ID)].Pause();
    }
    ignoreParticles=true;
}

void TankVehicle::drawParticles()
{
    dirtSystem->render();
    engineSystem->render();
}

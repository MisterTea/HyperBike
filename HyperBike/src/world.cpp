/*
**  ClanLib SDK
**  Copyright (c) 1997-2010 The ClanLib Team
**
**  This software is provided 'as-is', without any express or implied
**  warranty.  In no event will the authors be held liable for any damages
**  arising from the use of this software.
**
**  Permission is granted to anyone to use this software for any purpose,
**  including commercial applications, and to alter it and redistribute it
**  freely, subject to the following restrictions:
**
**  1. The origin of this software must not be misrepresented; you must not
**     claim that you wrote the original software. If you use this software
**     in a product, an acknowledgment in the product documentation would be
**     appreciated but is not required.
**  2. Altered source versions must be plainly marked as such, and must not be
**     misrepresented as being the original software.
**  3. This notice may not be removed or altered from any source distribution.
**
**  Note: Some of the libraries ClanLib may link to may have additional
**  requirements or restrictions.
**
**  File Author(s):
**
**    
*/

#include "precomp.h"

#include "world.h"
#include "tankvehicle.h"
#include "building.h"
#include "PostProcessing.h"

void DestructionListener::SayGoodbye(b2Joint* joint)
{
}

int MAX_TRACK_LENGTH = 52000;
int TRACK_LENGTH = MAX_TRACK_LENGTH;

int DEVELOPER_MODE = 1;

World::World(WorldInput &input) 
: 
cameraPosition(JGTL::Vector2<float>(0,0),0.005f),
cameraPositionBG(JGTL::Vector2<float>(0,0),0.005f),
cameraPositionPrevBGX(0),
stateBuffers(60),
eventBuffers(60),
zoomedWidth(SCREEN_WIDTH),
zoomedHeight(SCREEN_HEIGHT),
zoom(1.0f,0.001),
displayPhysics(false),
timeSincePlayerFinish(0)
//CARE: Do not put "input." here because input might change
{
    //The game mode should not come from the replay
    gameMode = input.gameMode;

    if(gameMode==GAME_MODE_REPLAY)
    {
        replayBufferFile = gzopen("Replay.out","rb");
        eventBufferFile = gzopen("Events.out","rb");
        gzread(eventBufferFile,&input,sizeof(WorldInput));
    }
    else
    {
        replayBufferFile = gzopen("Replay.out","wb");
        eventBufferFile = gzopen("Events.out","wb");
        gzwrite(eventBufferFile,&input,sizeof(WorldInput));
    }

    playerBikeIndex = input.playerBikeIndex;
    viewBikeIndex = input.playerBikeIndex;
    latency = input.latency;
    numLaps = input.numLaps;
    for(int a=0;a<input.numHumanPlayers;a++)
    {
        humanPlayers.push_back(input.humanPlayers[a]);
    }
    playerCount = input.playerCount;

    if(input.gameMode==GAME_MODE_MULTIPLAYER)
    {
        DEVELOPER_MODE=0;
    }

    m_debugDraw = new DebugDraw();

    {
        ifstream infile((string("Gfx/Landscapes/")+input.landscape+string("/Landscape.dat")).c_str());

        bool first=true;
        while(true)
        {
            Landscape l;
            string name;
            infile >> name;
            if(first)
            {
                first=false;
                dirtTrackTex.LoadFromFile(name);
                infile >> name;
                bottomTrackTex.LoadFromFile(name);
                continue;
            }
            if(name == string("__FINISHED__"))
            {
                break;
            }
            int FG;
            infile >> FG;
            l.image.LoadFromFile(name);
            int tmpheight;
            infile >> l.speedup >> l.ymin >> tmpheight;
            l.ymax = l.ymin + tmpheight;
            l.xsize = (l.image.GetWidth()*tmpheight)/l.image.GetHeight();
            if(FG)
            {
                landscapesFG.push_back(l);
            }
            else
            {
                landscapesBG.push_back(l);
            }
        }
    }
    oilSlickTex.LoadFromFile("Gfx/Obstacles/OilSlick.png");
    boostLevelImage.LoadFromFile("Gfx/GUI/BoostLevel.png");
    boostingLevelImage.LoadFromFile("Gfx/GUI/BoostLevelWhite.png");
    speedLevelImage.LoadFromFile("Gfx/GUI/SpeedLevel.png");

    font.LoadFromFile("Font/MegalopolisExtra.otf");

    dragging = false;
    mouseButtonDown = sf::Mouse::ButtonCount;
    editSegment=0;
    trackDirty = true;

}

void World::initialize(WorldInput input)
{
    //Init box2d
    b2Vec2 gravity;
    //gravity.Set(0.0f, 10.0f);
    gravity.Set(0.0f, 5.0f);
    bool doSleep = true;
    m_world = new b2World(gravity, doSleep);
    m_textLine = 30;
    m_pointCount = 0;

    m_world->SetDestructionListener(&m_destructionListener);
    m_world->SetContactListener(this);
    m_world->SetDebugDraw(m_debugDraw);

    m_stepCount = 0;

    b2EdgeShape shape;
    b2BodyDef bodyDef;
    shape.Set(
        b2Vec2(-2000*WORLD_PHYSICS_RATIO,510*WORLD_PHYSICS_RATIO),
        b2Vec2(100000*WORLD_PHYSICS_RATIO,510*WORLD_PHYSICS_RATIO)
        );
    grassBody = m_world->CreateBody(&bodyDef);
    grassBody->SetUserData(this);
    grassBody->SetTransform(b2Vec2(0,0),0.0);
    b2Fixture* fixture = grassBody->CreateFixture(&shape, 0.0f);
    fixture->SetFriction(0.9f);
    grassBody->setZPosition(-1e6);
    grassBody->setZWidth(2e6);

    loadDefaultTrack();

    // Add some tanks
    initLevel(input);

    tick=0;

    spedometerTex.LoadFromFile("Gfx/GUI/manometer_1.png");

    //Set up the UI elements
    {        
        shared_ptr<sf::Sprite> sprite(new sf::Sprite(spedometerTex));
        spedometerPosition = JGTL::Vector2<int>(SCREEN_WIDTH-273,50);
        sprite->SetPosition(spedometerPosition.x,spedometerPosition.y);
        depthSpriteMapGUI.insert(pair<int,shared_ptr<sf::Sprite> >(10,sprite));
    }

    {        
        awesomeJumpImage.LoadFromFile("Gfx/GUI/AwesomeJump.png");
        awesomeJump = shared_ptr<sf::Sprite>(new sf::Sprite(awesomeJumpImage));
        awesomeJump->SetOrigin(awesomeJumpImage.GetWidth()/2,awesomeJumpImage.GetHeight()/2);
        awesomeJump->SetPosition(spedometerPosition.x,spedometerPosition.y + 300);
    }

    {        
        goodJumpImage.LoadFromFile("Gfx/GUI/GoodJump.png");
        goodJump = shared_ptr<sf::Sprite>(new sf::Sprite(goodJumpImage));
        goodJump->SetOrigin(goodJumpImage.GetWidth()/2,goodJumpImage.GetHeight()/2);
        goodJump->SetPosition(spedometerPosition.x,spedometerPosition.y + 300);
    }

    {        
        badJumpImage.LoadFromFile("Gfx/GUI/BadJump.png");
        badJump = shared_ptr<sf::Sprite>(new sf::Sprite(badJumpImage));
        badJump->SetOrigin(badJumpImage.GetWidth()/2,badJumpImage.GetHeight()/2);
        badJump->SetPosition(spedometerPosition.x,spedometerPosition.y + 300);
    }

    {        
        injuryImage.LoadFromFile("Gfx/GUI/Injury.png");
        injury = shared_ptr<sf::Sprite>(new sf::Sprite(injuryImage));
        injury->SetPosition(0,0);
        injury->SetScale(float(SCREEN_WIDTH)/injuryImage.GetWidth(),float(SCREEN_HEIGHT)/injuryImage.GetHeight());
        injury->SetColor(sf::Color(255,255,255,0));
    }

}

World::~World()
{
    // Delete all gameobjects
    objects.clear();
    tanks.clear();
    tankPositions.clear();
    obstacles.clear();

    awesomeJump.reset();
    goodJump.reset();
    badJump.reset();
    depthSpriteMap.clear();
    depthSpriteMapGUI.clear();
    spriteDisplayTimeGUI.clear();

    //free all images
    nameImageMap.clear();

    gzclose(replayBufferFile);
    gzclose(eventBufferFile);

    delete m_world;

    delete m_debugDraw;
}

void World::clearTrack()
{
    for(int a=0;a<obstacles.size();a++)
    {
        for(int b=0;b<obstacles[a]->sprites.size();b++)
        {
            removeSprite(obstacles[a]->sprites[b]);
        }
        if(obstacles[a]->rigidBody)
        {
            m_world->DestroyBody(obstacles[a]->rigidBody);
        }
    }
    obstacles.clear();

    trackHeights.clear();
}

void World::loadDefaultTrack()
{
    clearTrack();

    trackHeights.push_back(JGTL::Vector2<int>(-2000,500));
    trackHeights.push_back(JGTL::Vector2<int>(TRACK_LENGTH,500));

    if(gameMode != GAME_MODE_EDITOR)
    {
        for(int a=2000,b=0;a<TRACK_LENGTH-2000;a+=2000,b=(b+1)%DESIGN_TYPE_END)
        {
            addDesign(
                //JGTL::Vector2<int>(a,150*((a%6000)/3000)),
                JGTL::Vector2<int>(a,0),
                (DesignType)b,
                0
                );
        }

        map<string,shared_ptr<ObstacleDefinition> >::iterator it = obstacleDefinitionMap.begin();
        for(int a=3000,b=0,c=0;a<TRACK_LENGTH-2000;a+=2000,b=(b+1)%5,it++)
        {
            if(it==obstacleDefinitionMap.end())
                it = obstacleDefinitionMap.begin();

            int lane = b;
            int obs = c;

            while( (5-lane) < it->second->zWidth/100)
            {
                lane--;
            }
            JGTL::Vector2<int> loc(a,lane);
            if(checkNewObstacle(loc,it->second->name))
            {
                addObstacle(
                    loc,
                    it->second->name
                    );
            }
        }
    }

    generateTerrain();
}

void World::initLevel(WorldInput input)
{
    vector<string> playerNames;
    for(int a=0;a<input.playerCount;a++)
    {
        playerNames.push_back(string(input.playerNames[a],strlen(input.playerNames[a])));
    }

    if(gameMode==GAME_MODE_EDITOR)
    {
    }
    else
    {
        for(int a=0;a<playerCount;a++)
        {
            int oppa = playerCount-a-1;
            bool useAI = find(humanPlayers.begin(),humanPlayers.end(),a)==humanPlayers.end();
            shared_ptr<TankVehicle> tank(new TankVehicle(TankVehicle::SPACE_SHOOT, a+1, useAI, playerNames[a]));
            tank->setPosition(JGTL::Vector3<int>( (oppa/5)*200, 300, (a%5)*100 + 50));
            addTank(tank);
            tank->setRagdollMode(RAGDOLL_BIKE);
        }
        //Initialize tank race positions
        for(int b=0;b<tankPositions.size();b++)
        {
            tankPositions[b]->racePosition = int(tanks.size())-b;
        }

        //Order tanks according to position
        for(int a=0;a<int(tankPositions.size())-1;a++)
        {
            int b=a;
            while(
                tankPositions[b]->lap > tankPositions[b+1]->lap ||
                (tankPositions[b]->lap == tankPositions[b+1]->lap && tankPositions[b]->position.x > tankPositions[b+1]->position.x)
                )
            {
                swap(tankPositions[b],tankPositions[b+1]);
                tankPositions[b]->racePosition = int(tanks.size())-b;
                tankPositions[b+1]->racePosition = int(tanks.size())-(b+1);
                b--;
                if(b==-1)
                {
                    break;
                }
            }
        }
    }
}

void World::generateTerrain()
{
    trackDirty=false;
    for(int a=0;a<trackBodies.size();a++)
    {
        m_world->DestroyBody(trackBodies[a]);
    }
    trackBodies.clear();

    //Check to see if any obstacles need to be destroyed
    for(int a=int(obstacles.size())-1;a>=0;a--)
    {
        shared_ptr<ObstacleDefinition> od = obstacles[a]->definition;

        JGTL::Range<float> obsRange(
            obstacles[a]->positionXZ.x + od->xRange.low,
            obstacles[a]->positionXZ.x + od->xRange.high
            );

        for(int b=0;b<(int)trackHeights.size();b++)
        {
            if(obsRange.containsPoint(trackHeights[b].x))
            {
                deleteObstacle(obstacles[a]);
                break;
            }
            if(b)
            {
                JGTL::Range<float> trackRange(
                    trackHeights[b-1].x,
                    trackHeights[b].x
                    );
                if(obsRange.isOverlapping(trackRange))
                {
                    if(trackHeights[b-1].y != trackHeights[b].y)
                    {
                        deleteObstacle(obstacles[a]);
                        break;
                    }
                }
            }
        }
    }

    for(int a=1;a<trackHeights.size();a++)
    {
        b2PolygonShape shape;
        b2BodyDef bodyDef;

        vector<b2Vec2> vertices;
        vertices.push_back(
            b2Vec2(
            trackHeights[a].x*WORLD_PHYSICS_RATIO,
            trackHeights[a].y*WORLD_PHYSICS_RATIO
            )
            );
        vertices.push_back(
            b2Vec2(
            trackHeights[a].x*WORLD_PHYSICS_RATIO,
            1000*WORLD_PHYSICS_RATIO
            )
            );
        vertices.push_back(
            b2Vec2(
            trackHeights[a-1].x*WORLD_PHYSICS_RATIO,
            1000*WORLD_PHYSICS_RATIO
            )
            );
        vertices.push_back(
            b2Vec2(
            trackHeights[a-1].x*WORLD_PHYSICS_RATIO,
            trackHeights[a-1].y*WORLD_PHYSICS_RATIO
            )
            );
        shape.Set(&vertices[0],vertices.size());

        b2Body *trackBody = m_world->CreateBody(&bodyDef);
        trackBody->SetUserData(this);
        trackBody->SetTransform(b2Vec2(0,0),0.0);
        b2Fixture* fixture = trackBody->CreateFixture(&shape, 0.0f);
        fixture->SetFriction(0.9f);
        trackBody->setZPosition(0);
        trackBody->setZWidth(500*WORLD_PHYSICS_RATIO);
        trackBodies.push_back(trackBody);
    }

    for(int a=0;a<obstacles.size();a++)
    {
        if(obstacles[a]->rigidBody)
        {
            m_world->DestroyBody(obstacles[a]->rigidBody);
        }

        shared_ptr<ObstacleDefinition> od = obstacles[a]->definition;

        if(od->shapes.size())
        {
            b2BodyDef bodyDef;
            b2Body *obstacleBody = m_world->CreateBody(&bodyDef);
            obstacleBody->SetUserData(this);
            obstacleBody->SetTransform(b2Vec2(obstacles[a]->positionXZ.x*WORLD_PHYSICS_RATIO,getTrackHeight(obstacles[a]->positionXZ.x)*WORLD_PHYSICS_RATIO),0);
            obstacleBody->setZPosition(obstacles[a]->positionXZ.y*100*WORLD_PHYSICS_RATIO);
            obstacleBody->setZWidth(od->zWidth*WORLD_PHYSICS_RATIO);
            for(int s=0;s<od->shapes.size();s++)
            {
                b2Fixture *fixture;
                fixture = obstacleBody->CreateFixture(od->shapes[s].get(),0.0f);
                fixture->SetFriction(0.9f);
            }
            obstacles[a]->rigidBody = obstacleBody;
        }

        int y = getTrackHeight(obstacles[a]->positionXZ.x);
        for(int b=0;b<(int)obstacles[a]->sprites.size();b++)
        {
            obstacles[a]->sprites[b]->SetPosition(
                obstacles[a]->positionXZ.x,
                y+obstacles[a]->positionXZ.y*50
                );
        }
    }
}

void World::addObject(shared_ptr<GameObject> object)
{
    objects.push_back(object);
}

void World::addTank(shared_ptr<TankVehicle> tank)
{
    objects.push_back(tank);
    tanks.push_back(tank);
    tankPositions.push_back(tank);
}

void World::inputStart(InputType inputType)
{
    if(DEVELOPER_MODE)
    {
        if(inputType==INPUT_EDITOR_MOVE_LEFT)
        {
            cameraPosition.potentialValue.x -= 500;
            cameraPositionBG.potentialValue.x -= 500;
        }
        if(inputType==INPUT_EDITOR_MOVE_RIGHT)
        {
            cameraPosition.potentialValue.x += 500;
            cameraPositionBG.potentialValue.x += 500;
        }
    }

    if(DEVELOPER_MODE && gameMode != GAME_MODE_EDITOR)
    {
        if(inputType == INPUT_ROTOR_RAGDOLL && tanks.size())
        {
            switch(tanks[playerBikeIndex]->getRagdollMode())
            {
            case 0:
                tanks[playerBikeIndex]->setRagdollMode(RAGDOLL_BIKE);
                break;
            case RAGDOLL_BIKE:
                tanks[playerBikeIndex]->setRagdollMode(RAGDOLL_BIKE|RAGDOLL_DRIVER);
                break;
            case (RAGDOLL_BIKE|RAGDOLL_DRIVER):
                tanks[playerBikeIndex]->setRagdollMode(0);
                break;
            }
        }
        if(inputType == INPUT_REWIND_WORLD)
        {
            for(int a=tick-60;a<=tick;a++)
            {
                eventBuffers.get(a)->clear();
            }
            tick -= 60;
            int dummySize = STATE_FRAME_SIZE;
            unsigned char *buf = stateBuffers.get(tick)->data();
            saveOrLoadState(buf,dummySize,false);
        }
    }

    switch(inputType)
    {
    case INPUT_BEGIN_STUNT:
        addEvent(BEGIN_STUNT);
        break;
    case INPUT_INCREASE_GEAR:
        addEvent(INCREASE_GEAR);
        break;
    case INPUT_DECREASE_GEAR:
        addEvent(DECREASE_GEAR);
        break;
    case INPUT_ENABLE_BOOST:
        addEvent(ENABLE_BOOST);
        break;
    case INPUT_JETS_COUNTER_CLOCKWISE:
        addEvent(JETS_COUNTER_CLOCKWISE);
        break;
    case INPUT_JETS_CLOCKWISE:
        addEvent(JETS_CLOCKWISE);
        break;
    case INPUT_CHANGE_LANE_UP:
        addEvent(CHANGE_LANE_UP);
        break;
    case INPUT_CHANGE_LANE_DOWN:
        addEvent(CHANGE_LANE_DOWN);
        break;
    case INPUT_BAIL:
        addEvent(BAIL);
    default:
        break;
    }

    if(gameMode==GAME_MODE_REPLAY)
    {
        switch(inputType)
        {
        case INPUT_CHANGE_VIEW_UP:
            viewBikeIndex = (viewBikeIndex+tanks.size()-1)%tanks.size();
            break;
        case INPUT_CHANGE_VIEW_DOWN:
            viewBikeIndex = (viewBikeIndex+1)%tanks.size();
            break;
        }
    }
}

void World::inputStop(InputType inputType)
{
    switch(inputType)
    {
    case INPUT_INCREASE_GEAR:
        addEvent(DECREASE_GEAR);
        break;
    case INPUT_DECREASE_GEAR:
        addEvent(INCREASE_GEAR);
        break;
    case INPUT_JETS_COUNTER_CLOCKWISE:
        addEvent(JETS_CLOCKWISE);
        break;
    case INPUT_JETS_CLOCKWISE:
        addEvent(JETS_COUNTER_CLOCKWISE);
        break;
    case INPUT_CHANGE_LANE_UP:
        addEvent(CHANGE_LANE_DOWN);
        break;
    case INPUT_CHANGE_LANE_DOWN:
        addEvent(CHANGE_LANE_UP);
        break;
    }
}

void World::onMouseDown(const sf::Event &event)
{
    mousePressedScreen.x = event.MouseButton.X;
    mousePressedScreen.y = event.MouseButton.Y;

    int startHeight = -(zoomedHeight-SCREEN_HEIGHT)/2 + cameraPosition.actualValue.y;
    int startWidth = -(zoomedWidth-SCREEN_WIDTH)/2 + cameraPosition.actualValue.x;

    mousePressedAbsolute.x = startWidth + int(event.MouseButton.X*zoom.actualValue);
    mousePressedAbsolute.y = startHeight + int(event.MouseButton.Y*zoom.actualValue);

    mouseButtonDown = event.MouseButton.Button;

    segmentPositions.clear();
    segmentAngles.clear();

    if(tanks.size())
    {
        for(int a=0;a<tanks[playerBikeIndex]->getNumSegments();a++)
        {
            segmentPositions.push_back(PHYSICS_WORLD_RATIO*tanks[playerBikeIndex]->getSegment(a)->rigidBody->GetPosition());
            segmentAngles.push_back(tanks[playerBikeIndex]->getSegment(a)->rigidBody->GetAngle());
        }
    }

    if(event.MouseButton.Button == sf::Mouse::Right)
    {
        //radial_menu->clear_items();
        //radial_menu->add_item("Ramp");
        //radial_menu->add_item("Open");
        //radial_menu->add_item("Close");
        //radial_menu->add_item("Push");
        //radial_menu->add_item("Pick up"); 
        //radial_menu->add_item("Kick");
        //	radialMenu->add_item("Item 6");
        //	radialMenu->add_item("Item 7");
        //	radialMenu->add_item("Item 8");

        //radial_menu->show(event.MouseButton.X,event.MouseButton.Y);
    }
}

void World::onMouseUp(const sf::Event &event)
{
    int startHeight = -(zoomedHeight-SCREEN_HEIGHT)/2 + cameraPosition.actualValue.y;
    int startWidth = -(zoomedWidth-SCREEN_WIDTH)/2 + cameraPosition.actualValue.x;

    mouseReleasedAbsolute.x = startWidth + int(event.MouseButton.X*zoom.actualValue);
    mouseReleasedAbsolute.y = startHeight + int(event.MouseButton.Y*zoom.actualValue);

    if(gameMode == GAME_MODE_EDITOR && event.MouseButton.X>100 && event.MouseButton.Y>100 && mousePressedAbsolute.x<TRACK_LENGTH-2000 && mousePressedAbsolute.x>0 )
    {
        int trackPressPosX = (mouseReleasedAbsolute.x+25)/50*50;
        int trackPressPosY = min(500,(mousePressedAbsolute.y+50)/100*100);
        bool finished=false;

        if(event.MouseButton.Button==sf::Mouse::Left)
        {
            //replace any nearby points
            for(int a=1;a<trackHeights.size()-1;a++)
            {
                if(abs(trackHeights[a].x-trackPressPosX)<50)
                {
                    int shift = trackPressPosY - trackHeights[a].y;
                    for(int b=a;b<trackHeights.size();b++)
                    {
                        trackHeights[b].y = min(500,trackHeights[b].y+shift);
                        finished=true;
                    }
                    if(finished)
                    {
                        break;
                    }
                }
            }

            if(!finished)
            {
                //add new point
                for(int a=1;a<trackHeights.size();a++)
                {
                    if(trackHeights[a].x>trackPressPosX)
                    {
                        int yPos = getTrackHeight(trackPressPosX);
                        cout << trackPressPosY << ' ' << yPos << endl;
                        int shift = trackPressPosY - yPos;
                        if(shift>0)
                        {
                            shift = (shift+50)/100*100;
                        }
                        else
                        {
                            shift = (shift-50)/100*100;
                        }
                        cout << "SHIFTING TERRAIN BY " << shift << endl;
                        trackHeights.insert(trackHeights.begin()+a,JGTL::Vector2<int>(trackPressPosX,trackPressPosY));
                        for(int b=a+1;b<trackHeights.size();b++)
                        {
                            trackHeights[b].y = min(500,trackHeights[b].y+shift);
                        }
                        break;
                    }
                }
            }
        }
        if(event.MouseButton.Button==sf::Mouse::Middle)
        {
            //Destroy any nearby points
            for(int a=int(trackHeights.size())-2;a>=1;a--)
            {
                if(abs(trackHeights[a].x-mousePressedAbsolute.x)<50)
                {
                    trackHeights.erase(trackHeights.begin()+a);
                }
            }
        }
        if(event.MouseButton.Button==sf::Mouse::Right)
        {
            //Create obstacle
            JGTL::Vector2<int> loc(
                mouseReleasedAbsolute.x,
                (mousePressedAbsolute.y-getTrackHeight(mouseReleasedAbsolute.x))/50
                );
            if(loc.y>=0 && loc.y<5)
            {
                if(obstacleBrush.length()==0)
                {
                    shared_ptr<StaticObstacle> obs = world->getObstacleAtLocation(
                        JGTL::Range<int>(loc.x-10,loc.x+10),
                        loc.y
                        );
                    if(obs)
                    {
                        deleteObstacle(obs);
                    }
                }
                else if(checkNewObstacle(loc,obstacleBrush))
                {
                    loc.x = (loc.x/50)*50;
                    addObstacle(loc,obstacleBrush);
                }
            }
        }
    }

    generateTerrain();

    dragging = false;
    mouseButtonDown = sf::Mouse::ButtonCount;
}

void World::onMouseMove(const sf::Event &event)
{
    // Expand drag area
    if(mouseButtonDown!=sf::Mouse::ButtonCount)
    {
        dragging = true;
    }
}

void World::addEvent(WorldEventType type,int bikeIndex)
{
    if(gameMode!=GAME_MODE_REPLAY)
    {
        int eventTime = tick+latency;
        eventBuffers.get(eventTime)->push_back(WorldEvent(eventTime,type,bikeIndex));
    }
}

int AT_CURRENT_TIME = 1;

bool World::update(int timeElapsed)
{
    injury->SetColor(sf::Color(255,255,255,(unsigned char)max(0,int(injury->GetColor().a)-timeElapsed)));

    if(gameMode==GAME_MODE_EDITOR)
    {
        //Update terrain if dirty
        if(trackDirty)
        {
            generateTerrain();
        }
        zoom.potentialValue = 5;
        zoom.update(timeElapsed);
        cameraPosition.update(timeElapsed);
        cameraPositionBG.update(timeElapsed);
        return true;
    }

    if(gameMode==GAME_MODE_REPLAY)
    {
        /*
        int size;
        fread(&size,sizeof(int),1,replayBufferFile);
        StateBuffer buffer;
        unsigned char *bufPtr = buffer.data();
        int bytesRead = fread(bufPtr,1,size,replayBufferFile);
        if(bytesRead!=size)
        {
            cout << "OOPS" << endl;
            exit(1);
        }
        saveOrLoadState(bufPtr,size,false);
        return true;
        */
        int sequencesRead = gzread(
            eventBufferFile,
            eventBuffers.get(tick),
            sizeof(WorldEventSequence)
            );
        if(!sequencesRead)
        {
            //Done with replay mode
            nextGameMode = GAME_MODE_MAIN_MENU;
            return true;
        }
    }

    if(tick>=latency)
    {
        memset(gotTick,0,sizeof(unsigned char)*MAX_PLAYERS);
        for(int a=0;a<(int)eventBuffers.get(tick)->size();a++)
        {
            if((*eventBuffers.get(tick))[a].type == TICK_FINISHED)
            {
                gotTick[ (*eventBuffers.get(tick))[a].bikeIndex ] = true;
            }
        }
        for(int a=0;a<(int)tanks.size();a++)
        {
            if(tanks[a]->useAI==false)
            {
                if(gotTick[a]==false)
                {
                    //Waiting on someone's tick
                    return false;
                }
            }
        }
    }

    if(tick-stateBuffers.presentBufferOffset >= 60)
    {
        stateBuffers.advance(false);
        eventBuffers.advance(true);
    }

    if(gameIsPlaying(gameMode))
    {
#if 1
        int size = STATE_FRAME_SIZE;
        unsigned char* bufPtr = stateBuffers.get(tick)->data();
        saveOrLoadState(bufPtr,size,true);
        bufPtr = stateBuffers.get(tick)->data();
        size = (STATE_FRAME_SIZE-size);
        //cout << "Frame size: " << size << endl;

        gzwrite(replayBufferFile,&size,sizeof(int));
        if(gzwrite(replayBufferFile,bufPtr,size)!=size)
        {
            cout << "OOPS" << endl;
        }

        gzwrite(
            eventBufferFile,
            eventBuffers.get(tick),
            sizeof(WorldEventSequence)
            );
#endif
    }
    else if(gameMode==GAME_MODE_REPLAY)
    {
        int size = STATE_FRAME_SIZE;
        unsigned char* bufPtr = stateBuffers.get(tick)->data();
        saveOrLoadState(bufPtr,size,true);
        bufPtr = stateBuffers.get(tick)->data();
        size = (STATE_FRAME_SIZE-size);

        //Use the replay file to validate the replay
        unsigned char oldbuf[STATE_FRAME_SIZE];
        int oldsize;
        gzread(replayBufferFile,&oldsize,sizeof(int));
        gzread(replayBufferFile,oldbuf,oldsize);

        if(size!=oldsize)
        {
            printf("SIZE MISMATCH!\n");
            CREATE_PAUSE("ERROR TRYING TO VALIDATE REPLAY!!!\n");
        }

        if(memcmp(oldbuf,bufPtr,oldsize))
        {
            for(int a=0;a<oldsize;a++)
            {
                if(oldbuf[a]!=bufPtr[a])
                {
                    printf("%d) %d != %d\n",a,int(oldbuf[a]),int(bufPtr[a]));
                }
            }
            CREATE_PAUSE("ERROR TRYING TO VALIDATE REPLAY!!!\n");
        }

    }

    /*
    if(AT_CURRENT_TIME && tick && tick>8 && tick%60==0)
    {
        //cout << "REWIND!!!\n";
        AT_CURRENT_TIME=0;
        int prevtick=tick;
        tick -= 8;
        int size = STATE_FRAME_SIZE;
        unsigned char* bufPtr = stateBuffers.get(tick)->data();
        saveOrLoadState(bufPtr,size,false);
        while(tick != prevtick)
        {
            update();
        }
        AT_CURRENT_TIME=1;
    }
    */

    //Update terrain if dirty
    if(trackDirty)
    {
        generateTerrain();
    }

    if(timeSincePlayerFinish==0)
    {
        //Race is still going
        if(gameMode==GAME_MODE_SINGLEPLAYER)
        {
            if(tanks[playerBikeIndex]->finishTime)
            {
                //Race just ended!
                tanks[playerBikeIndex]->useAI=true;

                timeSincePlayerFinish += timeElapsed;

                int place=1;
                for(int a=0;a<tanks.size();a++)
                {
                    if(tanks[a]->finishTime > tanks[playerBikeIndex]->finishTime)
                    {
                        place++;
                    }
                }
            }
        }
    }
    else
    {
        timeSincePlayerFinish += timeElapsed;
    }

    //Order tanks according to position
    for(int a=0;a<int(tankPositions.size())-1;a++)
    {
        int b=a;
        while(
            tankPositions[b]->lap > tankPositions[b+1]->lap ||
            (tankPositions[b]->lap == tankPositions[b+1]->lap && tankPositions[b]->position.x > tankPositions[b+1]->position.x)
            )
        {
            swap(tankPositions[b],tankPositions[b+1]);
            tankPositions[b]->racePosition = int(tanks.size())-b;
            tankPositions[b+1]->racePosition = int(tanks.size())-(b+1);
            b--;
            if(b==-1)
            {
                break;
            }
        }
    }

    //Process events
    for(int a=0;a<(int)eventBuffers.get(tick)->size();a++)
    {
        int bikeIndex = (*eventBuffers.get(tick))[a].bikeIndex;
        switch((*eventBuffers.get(tick))[a].type)
        {
        case INCREASE_GEAR:
            tanks[bikeIndex]->userGasOrBreak++;
            if(abs(tanks[bikeIndex]->userGasOrBreak)>1)
            {
                int breakme=0;
            }
            break;
        case DECREASE_GEAR:
            tanks[bikeIndex]->userGasOrBreak--;
            if(abs(tanks[bikeIndex]->userGasOrBreak)>1)
            {
                int breakme=0;
            }
            break;
        case CHANGE_LANE_DOWN:
            tanks[bikeIndex]->userLaneDelta++;
            break;
        case CHANGE_LANE_UP:
            tanks[bikeIndex]->userLaneDelta--;
            break;
        case ENABLE_BOOST:
            tanks[bikeIndex]->enableBoost();
            break;
        case JETS_COUNTER_CLOCKWISE:
            tanks[bikeIndex]->userJets--;
            break;
        case JETS_CLOCKWISE:
            tanks[bikeIndex]->userJets++;
            break;
        case BEGIN_STUNT:
            {
                float bodyAngle = fabsf(tanks[bikeIndex]->getSegment(SEGMENT_BODY)->rigidBody->GetAngle());
                while(bodyAngle<-M_PI)
                {
                    bodyAngle += 2*M_PI;
                }
                while(bodyAngle>M_PI)
                {
                    bodyAngle -= 2*M_PI;
                }
                cout << "BODY ANGLE: " << bodyAngle << endl;
                if(
                    tanks[bikeIndex]->isBackTireOnGround()==false && 
                    tanks[bikeIndex]->isFrontTireOnGround()==false && 
                    fabsf(tanks[bikeIndex]->getSegment(SEGMENT_BODY)->rigidBody->GetAngularVelocity()) < 1.25*M_PI &&
                    fabsf(bodyAngle)<M_PI_4
                    )
                {
                    cout << "BEGINNING STUNT!\n";
                    tanks[bikeIndex]->beginStunt();
                }
            }
            break;
        case BAIL:
            tanks[bikeIndex]->wipeout();
            break;
        case TICK_FINISHED:
            break;
        }
    }

    //Rendering code that is update-dependent
    if(AT_CURRENT_TIME)
    {
        if(tanks.size())
        {
            int playerPosIndex = int(tanks.size())-tanks[playerBikeIndex]->racePosition;
            for(int a=0;a<tankPositions.size();a++)
            {
                int ID = tankPositions[a]->ID;
                if(abs(a-playerPosIndex)<=4)
                {
                    tankPositions[a]->enableExtraMedia();
                }
                else
                {
                    tankPositions[a]->disableExtraMedia();
                }
            }
        }

        for(
            map<shared_ptr<sf::Sprite>,int>::iterator it = spriteDisplayTimeGUI.begin();
            it != spriteDisplayTimeGUI.end();
        )
        {
            it->second -= timeElapsed;
            if(it->second<=0)
            {
                for(
                    multimap<int,shared_ptr<sf::Sprite> >::iterator it2 = depthSpriteMapGUI.begin();
                    it2 != depthSpriteMapGUI.end();
                    it2++
                )
                {
                    if(it2->second == it->first)
                    {
                        depthSpriteMapGUI.erase(it2);
                        break;
                    }
                }
                map<shared_ptr<sf::Sprite>,int>::iterator itold = it;
                it++;
                spriteDisplayTimeGUI.erase(itold);
            }
            else
            {
                it++;
            }
        }

        zoom.update(timeElapsed);
        cameraPosition.update(timeElapsed);
        cameraPositionBG.update(timeElapsed);
        //cout << "Listener pos: " << (cameraPosition.actualValue.x+SCREEN_WIDTH/2)/100.0f << endl;
        sf::Listener::SetPosition( tanks[playerBikeIndex]->position.x/100.0f, 0.0f, 0.0f);

        if(tanks.size() && tanks[playerBikeIndex]->getRagdollMode()==RAGDOLL_BIKE)
        {
        }
        else if(tanks.size() && tanks[playerBikeIndex]->getRagdollMode()==0)
        {
            if(app->GetInput().IsKeyDown(sf::Key::Left))
            {
                tanks[playerBikeIndex]->setPosition(tanks[playerBikeIndex]->getPosition()+JGTL::Vector3<int>(-5,0,0));
                /*
                tanks[playerBikeIndex]->getCharacterBody()->ApplyLinearImpulse(
                b2Vec2(-10,0),
                tanks[playerBikeIndex]->getCharacterBody()->GetWorldCenter()
                );
                */
            }
            if(app->GetInput().IsKeyDown(sf::Key::Right))
            {
                tanks[playerBikeIndex]->setPosition(tanks[playerBikeIndex]->getPosition()+JGTL::Vector3<int>(5,0,0));
                /*
                tanks[playerBikeIndex]->getCharacterBody()->ApplyLinearImpulse(
                b2Vec2(10,0),
                tanks[playerBikeIndex]->getCharacterBody()->GetWorldCenter()
                );
                */
            }
        }
    }

    //Physics updates
    if(gameMode != GAME_MODE_EDITOR)
    {
        //Ragdoll testing
        if(DEVELOPER_MODE && gameMode != GAME_MODE_REPLAY)
        {
            if(mouseButtonDown==sf::Mouse::Left)
            {
                SegmentType parentSegmentType = tanks[playerBikeIndex]->getSegment(editSegment)->parentType;
                int parentSegmentIndex=-1;
                SegmentType editSegmentType = tanks[playerBikeIndex]->getSegment(editSegment)->type;

                for(int a=0;a<tanks[playerBikeIndex]->getNumSegments();a++)
                {
                    if(tanks[playerBikeIndex]->getSegment(a)->type == parentSegmentType)
                    {
                        parentSegmentIndex = a;
                    }
                    tanks[playerBikeIndex]->getSegment(a)->rigidBody->SetAwake(true);
                    tanks[playerBikeIndex]->getSegment(a)->rigidBody->SetLinearVelocity(b2Vec2(0,0));
                    tanks[playerBikeIndex]->getSegment(a)->rigidBody->SetAngularVelocity(0);
                }

                if(parentSegmentType != SEGMENT_END)
                {
                    for(int a=0;a<tanks[playerBikeIndex]->getNumSegments();a++)
                    {
                        //Force all segments besides the parent and current to go back to their original position
                        if(tanks[playerBikeIndex]->getSegment(a)->type!=parentSegmentType && a!=editSegment)
                        {
                            tanks[playerBikeIndex]->getSegment(a)->rigidBody->SetTransform(
                                WORLD_PHYSICS_RATIO*segmentPositions[a],
                                segmentAngles[a]
                            );
                        }

                    }
                }

                //Reposition the segment
                tanks[playerBikeIndex]->getSegment(editSegment)->rigidBody->SetTransform(
                    WORLD_PHYSICS_RATIO*b2Vec2(app->GetInput().GetMouseX()+int(cameraPosition.actualValue.x),app->GetInput().GetMouseY()+int(cameraPosition.actualValue.y)),
                    tanks[playerBikeIndex]->getSegment(editSegment)->rigidBody->GetAngle()
                    );

                //If this isn't the leaf node, reposition the parent too
                bool isLeaf=true;
                for(int a=0;a<tanks[playerBikeIndex]->getNumSegments();a++)
                {
                    if(tanks[playerBikeIndex]->getSegment(a)->parentType==editSegmentType)
                    {
                        isLeaf=false;
                        break;
                    }
                }
                if(!isLeaf && parentSegmentIndex>=0)
                {
                    b2Vec2 diffVec = b2Vec2(app->GetInput().GetMouseX(),app->GetInput().GetMouseY()) - WORLD_PHYSICS_RATIO*segmentPositions[editSegment];
                    tanks[playerBikeIndex]->getSegment(parentSegmentIndex)->rigidBody->SetTransform(
                        WORLD_PHYSICS_RATIO*segmentPositions[parentSegmentIndex] + diffVec,
                        tanks[playerBikeIndex]->getSegment(parentSegmentIndex)->rigidBody->GetAngle()
                        );
                }
            }
        }

	    m_world->SetWarmStarting(true);

        //JJG: turned off for performance reasons.
        m_world->SetContinuousPhysics(false);
        //m_world->SetContinuousPhysics(true);

        //m_world->SetSubStepping(true);

        float32 timeStep = 1.0f/60.0f;
        int TIMES_TO_RUN_PHYSICS = 1;
        for(int a=0;a<TIMES_TO_RUN_PHYSICS;a++)
        {
            m_pointCount = 0;

            if(a<(TIMES_TO_RUN_PHYSICS-1) || displayPhysics==0)
            {
                m_debugDraw->SetFlags(0);
            }
            else
            {
                uint32 flags = 0;
                flags += b2DebugDraw::e_shapeBit;
                flags += b2DebugDraw::e_jointBit;
                //flags += b2DebugDraw::e_aabbBit;
                flags += b2DebugDraw::e_pairBit;
                flags += b2DebugDraw::e_centerOfMassBit;
                m_debugDraw->SetFlags(flags);
            }
            m_world->Step(timeStep, 5, 5);

            if (timeStep > 0.0f)
            {
                ++m_stepCount;
            }

            for(int t=0;a<(int)tanks.size();a++)
            {
                tanks[a]->frontTireOnGround = tanks[a]->backTireOnGround = 0;
            }

            // Traverse the contact results.
            for (int32 i = 0; i < m_pointCount; ++i)
            {
                ContactPoint* point = m_points + i;

                b2Body* body1 = point->fixtureA->GetBody();
                b2Body* body2 = point->fixtureB->GetBody();

                for(int a=0;a<(int)tanks.size();a++)
                {
                    if(
                        (
                        body1==tanks[a]->getSegment(SEGMENT_BACK_WHEEL)->rigidBody //&&
                        //body2->GetUserData()==this //JJG: This allows acceleration on world only
                        ) ||
                        (
                        body2==tanks[a]->getSegment(SEGMENT_BACK_WHEEL)->rigidBody //&&
                        //body1->GetUserData()==this
                        )
                        )
                    {
                        tanks[a]->backTireOnGround=1;
                    }
                    if(
                        (
                        body1==tanks[a]->getSegment(SEGMENT_FRONT_WHEEL)->rigidBody //&&
                        //body2->GetUserData()==this
                        ) ||
                        (
                        body2==tanks[a]->getSegment(SEGMENT_FRONT_WHEEL)->rigidBody //&&
                        //body1->GetUserData()==this
                        )
                        )
                    {
                        tanks[a]->frontTireOnGround=1;
                    }
                }

                bool swapped=false;

                if(body2->GetUserData()==tanks[playerBikeIndex].get())
                {
                    swap(body1,body2);
                    swapped=true;
                }

                if(body1->GetUserData()==tanks[playerBikeIndex].get())
                {
                    int breakme=0;
                }

                for(int a=0;a<(int)tanks.size();a++)
                {
                    /*
                if(tanks[a]->inStunt())
                {
                    if(
                        (
                        body1==tanks[a]->getSegment("UpperLegRight")->rigidBody ||
                        body2==tanks[a]->getSegment("UpperLegRight")->rigidBody ||
                        body1==tanks[a]->getSegment("LowerLegLeft")->rigidBody ||
                        body2==tanks[a]->getSegment("LowerLegLeft")->rigidBody ||
                        body1==tanks[a]->getSegment("Chest")->rigidBody ||
                        body2==tanks[a]->getSegment("Chest")->rigidBody ||
                        body1==tanks[a]->getSegment("LowerLegRight")->rigidBody ||
                        body2==tanks[a]->getSegment("LowerLegRight")->rigidBody ||
                        body1==tanks[a]->getSegment("FootLeft")->rigidBody ||
                        body2==tanks[a]->getSegment("FootLeft")->rigidBody ||
                        body1==tanks[a]->getSegment("UpperArmRight")->rigidBody ||
                        body2==tanks[a]->getSegment("UpperArmRight")->rigidBody ||
                        body1==tanks[a]->getSegment("FootRight")->rigidBody ||
                        body2==tanks[a]->getSegment("FootRight")->rigidBody ||
                        body1==tanks[a]->getSegment("UpperLegLeft")->rigidBody ||
                        body2==tanks[a]->getSegment("UpperLegLeft")->rigidBody ||
                        body1==tanks[a]->getSegment("LowerArmLeft")->rigidBody ||
                        body2==tanks[a]->getSegment("LowerArmLeft")->rigidBody ||
                        body1==tanks[a]->getSegment("UpperArmLeft")->rigidBody ||
                        body2==tanks[a]->getSegment("UpperArmLeft")->rigidBody ||
                        body1==tanks[a]->getSegment("Head")->rigidBody ||
                        body2==tanks[a]->getSegment("Head")->rigidBody
                        ) && 
                        tanks[a]->getRagdollMode()==RAGDOLL_BIKE &&
                        (body1->GetUserData()!=tanks[a] || body2->GetUserData()!=tanks[a])
                        )
                    {
                        wipeout(a);
                    }
                }
                else
                */
                {
                    if(
                        (
                        body1==tanks[a]->getSegment(SEGMENT_HEAD)->rigidBody ||
                        body2==tanks[a]->getSegment(SEGMENT_HEAD)->rigidBody
                        ) &&
                        (body1->GetUserData()!=tanks[a].get() || body2->GetUserData()!=tanks[a].get())
                        )
                    {
                        if(tanks[a]->getRagdollMode()==RAGDOLL_BIKE)
                        {
                            tanks[a]->wipeout();
                        }
                    }
                    if(
                        tanks[a]->getRagdollMode()==RAGDOLL_BIKE_AND_DRIVER &&
                        (
                        body1==tanks[a]->getSegment(SEGMENT_HEAD)->rigidBody ||
                        body2==tanks[a]->getSegment(SEGMENT_HEAD)->rigidBody
                        ) 
                        )
                    {
                        if(a==playerBikeIndex)
                        {
                            injury->SetColor(sf::Color(255,255,255,(unsigned char)min(255,int(injury->GetColor().a)+50)));
                            if(soundLoopMap.find("Grunt")==soundLoopMap.end() || soundLoopMap["Grunt"].GetStatus()!=sf::Sound::Playing)
                            {
                                sf::Sound sound;
                                sound.SetBuffer(soundBufferMap["Grunt"][RNG->getInt(soundBufferMap["Grunt"].size())]);
                                soundLoopMap["Grunt"] = sound;
                                soundLoopMap["Grunt"].Play();
                            }
                        }
                    }
                }
                }
            }
        }

        // Update all gameobjects
        std::vector<shared_ptr<GameObject> >::iterator it;
        for(it = objects.begin(); it != objects.end(); )
        {
            // If update returns false, object should be deleted
            if((*it)->update(timeElapsed) == false)
            {
                it = objects.erase(it);
            }
            else
            {
                ++it;
            }
        }

        zoom.potentialValue = max(1.0f,min(2.0f,float(tanks[viewBikeIndex]->segments[SEGMENT_BODY].rigidBody->GetLinearVelocity().x) / 7.5f));
        float actualPotentialDiffX = cameraPosition.potentialValue.x - cameraPosition.actualValue.x;
        postProcessing->motionBlurLevel=0;
        if(tanks[viewBikeIndex]->getRagdollMode()==RAGDOLL_BIKE)
        {
            //Make camera follow bike
            cameraPosition.potentialValue.x = int(tanks[viewBikeIndex]->getSegment(SEGMENT_BODY)->rigidBody->GetPosition().x*PHYSICS_WORLD_RATIO) - SCREEN_WIDTH/4;
            cameraPosition.potentialValue.y = tanks[viewBikeIndex]->position.y-SCREEN_HEIGHT/2;
            postProcessing->motionBlurLevel = max(0, min(11,int(tanks[viewBikeIndex]->segments[SEGMENT_BODY].rigidBody->GetLinearVelocity().x)));
            if(tanks[viewBikeIndex]->inBoost==false)
            {
                //postProcessing->motionBlurLevel=2;
                postProcessing->motionBlurLevel=0;
            }

            if(cameraPosition.potentialValue.x-cameraPosition.actualValue.x<-TRACK_LENGTH/2)
            {
                //Assume we wrapped around the lap
                cameraPosition.actualValue.x = cameraPosition.potentialValue.x - actualPotentialDiffX;
            }
            else
            {
                cameraPositionBG.potentialValue.x += 
                    ((tanks[viewBikeIndex]->getSegment(SEGMENT_BODY)->rigidBody->GetPosition().x*PHYSICS_WORLD_RATIO) - SCREEN_WIDTH/4) - 
                    cameraPositionPrevBGX;
            }
            cameraPositionPrevBGX = 
                ((tanks[viewBikeIndex]->getSegment(SEGMENT_BODY)->rigidBody->GetPosition().x*PHYSICS_WORLD_RATIO) - SCREEN_WIDTH/4);
        }
        else if(tanks[viewBikeIndex]->getRagdollMode()==(RAGDOLL_BIKE|RAGDOLL_DRIVER))
        {
            //Make camera follow driver
            cameraPosition.potentialValue.x = int(tanks[viewBikeIndex]->getSegment(SEGMENT_CHEST)->rigidBody->GetPosition().x*PHYSICS_WORLD_RATIO) - SCREEN_WIDTH/4;
            cameraPosition.potentialValue.y = int(tanks[viewBikeIndex]->getSegment(SEGMENT_CHEST)->rigidBody->GetPosition().y*PHYSICS_WORLD_RATIO) - SCREEN_HEIGHT/2;

            if(cameraPosition.potentialValue.x-cameraPosition.actualValue.x<-TRACK_LENGTH/2)
            {
                //Assume we wrapped around the lap
                cameraPosition.actualValue.x = cameraPosition.potentialValue.x - actualPotentialDiffX;
            }
            else
            {
                cameraPositionBG.potentialValue.x += 
                    ((tanks[viewBikeIndex]->getSegment(SEGMENT_CHEST)->rigidBody->GetPosition().x*PHYSICS_WORLD_RATIO) - SCREEN_WIDTH/4) - 
                    cameraPositionPrevBGX;
            }
            cameraPositionPrevBGX = 
                ((tanks[viewBikeIndex]->getSegment(SEGMENT_CHEST)->rigidBody->GetPosition().x*PHYSICS_WORLD_RATIO) - SCREEN_WIDTH/4);
        }
        if(fabsf(cameraPosition.potentialValue.x - cameraPosition.actualValue.x)>1000)
        {
            cameraPosition.forceValue();
            cameraPositionBG.forceValue();
        }
    }

    addEvent(TICK_FINISHED);
    tick++;
    return true;
}

void World::saveOrLoadState(unsigned char* &buffer,int &size,bool save)
{
    for(int a=0;a<(int)tanks.size();a++)
    {
        tanks[a]->saveOrLoadState(buffer,size,save);
    }
}

void World::PostSolve(b2Contact* contact, const b2ContactImpulse* impulse)
{
    const b2Manifold* manifold = contact->GetManifold();

    if (manifold->pointCount == 0)
    {
        return;
    }

    if(contact->IsTouching()==false || contact->IsEnabled()==false)
    {
        return;
    }

    b2Fixture* fixtureA = contact->GetFixtureA();
    b2Fixture* fixtureB = contact->GetFixtureB();

    //b2PointState state1[b2_maxManifoldPoints], state2[b2_maxManifoldPoints];
    //b2GetPointStates(state1, state2, oldManifold, manifold);

    b2WorldManifold worldManifold;
    contact->GetWorldManifold(&worldManifold);

    for (int32 i = 0; i < manifold->pointCount && m_pointCount < k_maxContactPoints; ++i)
    {
        ContactPoint* cp = m_points + m_pointCount;
        cp->fixtureA = fixtureA;
        cp->fixtureB = fixtureB;
        cp->position = worldManifold.points[i];
        cp->normal = worldManifold.normal;
        //cp->state = state2[i];
        ++m_pointCount;
    }
}

/// Called when two fixtures begin to touch.
void World::BeginContact(b2Contact* contact)
{
}

/// Called when two fixtures cease to touch.
void World::EndContact(b2Contact* contact)
{
}

void World::draw(int timeElapsed)
{
    zoomedWidth = SCREEN_WIDTH*zoom.actualValue;
    zoomedHeight = SCREEN_HEIGHT*zoom.actualValue;

    int startHeight = -(zoomedHeight-SCREEN_HEIGHT)/2;
    int endHeight = SCREEN_HEIGHT + (zoomedHeight-SCREEN_HEIGHT)/2;

    int startWidth = -(zoomedWidth-SCREEN_WIDTH)/2;
    int endWidth = SCREEN_WIDTH + (zoomedWidth-SCREEN_WIDTH)/2;

    //Handling waving sprites
    awesomeJump->SetRotation(sinf(tick/50.0)*30);
    awesomeJump->SetScale(1.0 + sinf(tick/100.0)*0.25,1.0 + sinf(tick/100.0)*0.25);

    goodJump->SetRotation(sinf(tick/50.0)*30);
    goodJump->SetScale(1.0 + sinf(tick/100.0)*0.25,1.0 + sinf(tick/100.0)*0.25);

    badJump->SetRotation(sinf(tick/50.0)*30);
    badJump->SetScale(1.0 + sinf(tick/100.0)*0.25,1.0 + sinf(tick/100.0)*0.25);

    // Enable Z-buffer read and write
    glEnable(GL_TEXTURE_2D);
    glEnable(GL_DEPTH_TEST);
    glDepthMask(GL_TRUE);
    glClearDepth(1.f);

    // Clear depth buffer
    glClear(GL_DEPTH_BUFFER_BIT | GL_COLOR_BUFFER_BIT);
    glColor4f(1,1,1,1);

    //Enable blending
    glEnable(GL_BLEND); 
    glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA);

    GLCheck(glMatrixMode(GL_PROJECTION));
    GLCheck(glLoadIdentity());
    GLCheck(glOrtho(
        startWidth, 
        endWidth, 
        endHeight+cameraPosition.actualValue.y,
        startHeight+cameraPosition.actualValue.y,
        -10000000,
        10000000
        ));

    // Apply some transformations
    glMatrixMode(GL_MODELVIEW);
    glLoadIdentity();

#ifdef WIN32
    int GL_MIRRORED_REPEAT	= 0x8370;
    GLenum GL_TEXTURE_WRAP_R	= 0x8072;
#endif

	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_MIRRORED_REPEAT);
	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_MIRRORED_REPEAT);
	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_R, GL_MIRRORED_REPEAT);

    for(int a=0;a<landscapesBG.size();a++)
    {
        landscapesBG[a].image.Bind();

        glBegin(GL_QUADS);
        for(
            int xShift = ((int(-cameraPositionBG.actualValue.x*landscapesBG[a].speedup)) % landscapesBG[a].xsize) - landscapesBG[a].xsize*int(zoom.actualValue+1);
            xShift < zoomedWidth;
            xShift += landscapesBG[a].xsize
            )
        {
            int zval = (int(landscapesBG.size())-a-1)*-10;
            glTexCoord2f(0, 0); glVertex3f(xShift, landscapesBG[a].ymin, zval);
            glTexCoord2f(0, 1); glVertex3f(xShift,  landscapesBG[a].ymax, zval);
            glTexCoord2f(1, 1); glVertex3f(xShift+landscapesBG[a].xsize,  landscapesBG[a].ymax, zval);
            glTexCoord2f(1, 0); glVertex3f(xShift+landscapesBG[a].xsize, landscapesBG[a].ymin, zval);
        }
        glEnd();
    }

    dirtTrackTex.Bind();

	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_MIRRORED_REPEAT);
	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_MIRRORED_REPEAT);
	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_R, GL_MIRRORED_REPEAT);

    glBegin(GL_QUADS);
    JGTL::Vector2<float> th1;
    JGTL::Vector2<float> th2;
    JGTL::Range<float> screenRange(startWidth,endWidth);
    JGTL::Range<float> trackRange;
    for(int a=0;a<int(trackHeights.size())-1;a++)
    {
        JGTL::Vector2<float> trackDirection(trackHeights[a+1]-trackHeights[a]);
        trackDirection = trackDirection.rightHandNormal();
        float angle = fabsf(trackDirection.getAngle())/M_PI;
        angle = 1-angle; //reverse sun position
        angle = (angle*0.75f)+0.25f;

        th1 = trackHeights[a] - JGTL::Vector2<int>(cameraPosition.actualValue.x,0);
        th2 = trackHeights[a+1] - JGTL::Vector2<int>(cameraPosition.actualValue.x,0);
        trackRange.set(th1.x,th2.x);

        if(screenRange.isOverlapping(trackRange)==false)
            continue;

        glColor4f(angle,angle,angle, 1.0);
        glTexCoord2f(trackHeights[a].x/500.0f,0);
        glVertex3f(th1.x,th1.y,0.0f);

        glTexCoord2f(trackHeights[a+1].x/500.0f,0);
        glVertex3f(th2.x,th2.y,0.0f);

        glTexCoord2f(trackHeights[a+1].x/500.0f,1);
        glVertex3f(th2.x,th2.y+250,500.0f);

        glTexCoord2f(trackHeights[a].x/500.0f,1);
        glVertex3f(th1.x,th1.y+250,500.0f);
    }
    glEnd();

    bottomTrackTex.Bind();

	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_MIRRORED_REPEAT);
	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_MIRRORED_REPEAT);
	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_R, GL_MIRRORED_REPEAT);

    glBegin(GL_QUADS);
    for(int a=0;a<int(trackHeights.size())-1;a++)
    {
        JGTL::Vector2<float> trackDirection(trackHeights[a+1]-trackHeights[a]);
        trackDirection = trackDirection.rightHandNormal();
        float angle = fabsf(trackDirection.getAngle())/M_PI;
        angle = 1-angle; //reverse sun position
        angle = (angle*0.75f)+0.25f;

        th1 = trackHeights[a] - JGTL::Vector2<int>(cameraPosition.actualValue.x,0);
        th2 = trackHeights[a+1] - JGTL::Vector2<int>(cameraPosition.actualValue.x,0);
        trackRange.set(th1.x,th2.x);

        if(screenRange.isOverlapping(trackRange)==false)
            continue;

        glColor4f(1.0f,1.0f,1.0f, 1.0f);
        glTexCoord2f(trackHeights[a].x/500.0f,0);
        glVertex3f(th1.x,th1.y+250,500.0f);

        glTexCoord2f(trackHeights[a+1].x/500.0f,0);
        glVertex3f(th2.x,th2.y+250,500.0f);

        glTexCoord2f(trackHeights[a+1].x/500.0f,1);
        glVertex3f(th2.x,750,500.0f);

        glTexCoord2f(trackHeights[a].x/500.0f,1);
        glVertex3f(th1.x,750,500.0f);
    }
    glEnd();

    if(gameMode==GAME_MODE_EDITOR)
    {
        //Draw boxes for the track points
        glColor4f(0,0,0,1);
        glDisable(GL_TEXTURE_2D);
        glBegin(GL_QUADS);
        for(int a=0;a<int(trackHeights.size());a++)
        {
            th1 = trackHeights[a] - JGTL::Vector2<int>(cameraPosition.actualValue.x,0);

            if(screenRange.containsPoint(th1.x)==false)
                continue;

            glVertex3f(th1.x-10,th1.y-10,500.0f);
            glVertex3f(th1.x+10,th1.y-10,500.0f);
            glVertex3f(th1.x+10,th1.y+10,500.0f);
            glVertex3f(th1.x-10,th1.y+10,500.0f);
        }
        glEnd();
    }

    glColor4f(1,1,1,1);

    glDisable(GL_TEXTURE_2D);

    //Preserve previous render state
    GLCheck(glPushAttrib(GL_COLOR_BUFFER_BIT | GL_CURRENT_BIT   | GL_ENABLE_BIT  |
                         GL_TEXTURE_BIT      | GL_TRANSFORM_BIT | GL_VIEWPORT_BIT));
    GLCheck(glMatrixMode(GL_MODELVIEW));  GLCheck(glPushMatrix());
    GLCheck(glMatrixMode(GL_PROJECTION)); GLCheck(glPushMatrix());
    //GLCheck(glDisable(GL_ALPHA_TEST));
    GLCheck(glDisable(GL_DEPTH_TEST));
    GLCheck(glDisable(GL_LIGHTING)); 
    glEnable(GL_TEXTURE_2D);

    app->SetView(
        sf::View(
        sf::FloatRect(
        cameraPosition.actualValue.x+startWidth,
        cameraPosition.actualValue.y+startHeight,
        cameraPosition.actualValue.x+endWidth - (cameraPosition.actualValue.x+startWidth),
        cameraPosition.actualValue.y+endHeight - (cameraPosition.actualValue.y+startHeight)
        )
        )
        );

    //Draw particles
    for(int a=0;a<tanks.size();a++)
    {
        if(tanks[a]->ignoreParticles==false)
        {
            tanks[a]->drawParticles();
        }
    }

    // Draw all gameobjects
    std::vector<shared_ptr<GameObject> >::iterator it;
    for(it = objects.begin(); it != objects.end(); ++it)
        (*it)->updateSprites();

    //Draw physics debug info
    m_world->DrawDebugData();

    //Draw all sprites
    for(
        multimap<int,shared_ptr<sf::Sprite> >::iterator spriteIT = depthSpriteMap.begin();
        spriteIT != depthSpriteMap.end();
        spriteIT++
        )
    {
        app->Draw(*(spriteIT->second));
    }

    //Draw player names
    for(int a=0;a<(int)tanks.size();a++)
    {
        //if(tanks[a]->useAI==false)
        {
            sf::Vector2f pos = tanks[a]->nameSFML.GetPosition();
            sf::Color col = tanks[a]->nameSFML.GetColor();
            tanks[a]->nameSFML.SetColor(sf::Color(0,0,0,128));
            tanks[a]->nameSFML.SetPosition(pos.x+1,pos.y+1);
            app->Draw(tanks[a]->nameSFML);
            tanks[a]->nameSFML.SetColor(sf::Color(255,255,255,128));
            tanks[a]->nameSFML.SetPosition(pos.x-1,pos.y-1);
            app->Draw(tanks[a]->nameSFML);
            tanks[a]->nameSFML.SetPosition(pos);
            tanks[a]->nameSFML.SetColor(col);
            app->Draw(tanks[a]->nameSFML);
        }
    }

    app->SetView(
        sf::View(
        sf::FloatRect(
        0,
        0,
        SCREEN_WIDTH,
        SCREEN_HEIGHT
        )
        )
        );

    app->Draw(*injury);

    //Draw all GUI sprites
    for(
        multimap<int,shared_ptr<sf::Sprite> >::iterator spriteIT = depthSpriteMapGUI.begin();
        spriteIT != depthSpriteMapGUI.end();
        spriteIT++
        )
    {
        app->Draw(*(spriteIT->second));
    }

    if(tanks.size())
    {
        sf::Text lapString(string("LAP: ")+JGTL::toString(int(tanks[playerBikeIndex]->lap)+1)+string("/")+JGTL::toString(numLaps));
        lapString.SetFont(font);
        lapString.SetPosition(SCREEN_WIDTH-573+432,50+60);
        lapString.SetColor(sf::Color(0,0,0));
        lapString.SetCharacterSize(18);
        app->Draw(lapString);
    }

    if(tanks.size())
    {
        int playerPos=tanks[playerBikeIndex]->racePosition;
        sf::Text posString(string("POS: ")+JGTL::toString(playerPos)+string("/")+JGTL::toString(tanks.size()));
        posString.SetFont(font);
        posString.SetPosition(SCREEN_WIDTH-573+432,50+80);
        posString.SetColor(sf::Color(0,0,0));
        posString.SetCharacterSize(18);
        app->Draw(posString);
    }

    //Restore previous render state
    GLCheck(glMatrixMode(GL_PROJECTION)); GLCheck(glPopMatrix());
    GLCheck(glMatrixMode(GL_MODELVIEW));  GLCheck(glPopMatrix());
    GLCheck(glPopAttrib());

    glEnable(GL_DEPTH_TEST);
    glEnable(GL_TEXTURE_2D);

	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_REPEAT);
	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_REPEAT);
	glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_R, GL_REPEAT);

    for(int a=0;a<landscapesFG.size();a++)
    {
        landscapesFG[a].image.Bind();

        glBegin(GL_QUADS);
        for(
            int xShift = ((int(-cameraPositionBG.actualValue.x*landscapesFG[a].speedup)) % landscapesFG[a].xsize) - landscapesFG[a].xsize*int(zoom.actualValue+1);
            xShift < zoomedWidth;
            xShift += landscapesFG[a].xsize
            )
        {
            glTexCoord2f(0, 0); glVertex3f(xShift, landscapesFG[a].ymin, 1000000 + (a+1));
            glTexCoord2f(0, 1); glVertex3f(xShift,  landscapesFG[a].ymax, 1000000 + (a+1));
            glTexCoord2f(1, 1); glVertex3f(xShift+landscapesFG[a].xsize,  landscapesFG[a].ymax, 1000000 + (a+1));
            glTexCoord2f(1, 0); glVertex3f(xShift+landscapesFG[a].xsize, landscapesFG[a].ymin, 1000000 + (a+1));
        }
        glEnd();
    }

    glDisable(GL_DEPTH_TEST);

    GLCheck(glMatrixMode(GL_PROJECTION));
    GLCheck(glLoadIdentity());
    GLCheck(glOrtho(
        0, 
        SCREEN_WIDTH, 
        SCREEN_HEIGHT,
        0,
        -10000000,
        10000000
        ));

    if(gameMode != GAME_MODE_EDITOR)
    {
        if(tanks[playerBikeIndex]->inBoost)
        {
            //Draw openGL-based UI
            boostingLevelImage.Bind();
        }
        else
        {
            //Draw openGL-based UI
            boostLevelImage.Bind();
        }

        float boostPercent = min(1.0f,tanks[playerBikeIndex]->boostMeter/float(BOOST_METER_NEEDED));
        if(tanks[playerBikeIndex]->inBoost)
        {
            glColor3f(1,1,1);
        }
        else if(tanks[playerBikeIndex]->boostMeter>=BOOST_METER_NEEDED)
        {
            float intensity = 0.5f + 0.5*sinf(tick/30.0f*M_PI*2);
            glColor3f(intensity,intensity,intensity);
        }
        else
        {
            glColor3f(0.5f,0.5f,0.5f);
        }

        JGTL::Vector2<int> boostMeterTopLeft(spedometerPosition.x+44,spedometerPosition.y+71);
        JGTL::Vector2<int> boostMeterSize(103,77);
        JGTL::Ray2<float> boostMeterXRay(boostMeterTopLeft,JGTL::Vector2<int>(boostMeterSize.x,0));
        JGTL::Ray2<float> boostMeterYRay(boostMeterTopLeft,JGTL::Vector2<int>(0,boostMeterSize.y));

        glBegin(GL_TRIANGLE_FAN);
        glTexCoord2f(
            boostMeterXRay.getProjectionTVal(boostMeterTopLeft+JGTL::Vector2<int>(52,0)),
            boostMeterYRay.getProjectionTVal(boostMeterTopLeft+JGTL::Vector2<int>(0,52))
            ); 
        glVertex3f(boostMeterTopLeft.x+52, boostMeterTopLeft.y+52, 0);

        for(int a=0;a<int(240*boostPercent);a++)
        {
            float angle = (a-30)*M_PI/180.0f;
            float dist = 52;

            int x = cosf(angle)*-1*dist;
            int y = sinf(angle)*-1*dist;

            glTexCoord2f(
                boostMeterXRay.getProjectionTVal(boostMeterTopLeft+JGTL::Vector2<int>(52+x,0)),
                boostMeterYRay.getProjectionTVal(boostMeterTopLeft+JGTL::Vector2<int>(0,52+y))
                ); 
            glVertex3f(boostMeterTopLeft.x+52+x, boostMeterTopLeft.y+52+y, 0);
        }
        glEnd();

        //Draw openGL-based UI
        speedLevelImage.Bind();
        glColor3f(1,1,1);

        float speedPercent = min(1.0f,fabsf(tanks[playerBikeIndex]->segments[SEGMENT_BODY].rigidBody->GetLinearVelocity().x/20.0f));

        JGTL::Vector2<int> speedMeterTopLeft(spedometerPosition.x+27,spedometerPosition.y+57);
        JGTL::Vector2<int> speedMeterSize(137,100);
        JGTL::Ray2<float> speedMeterXRay(speedMeterTopLeft,JGTL::Vector2<int>(speedMeterSize.x,0));
        JGTL::Ray2<float> speedMeterYRay(speedMeterTopLeft,JGTL::Vector2<int>(0,speedMeterSize.y));

        glBegin(GL_TRIANGLE_FAN);
        glTexCoord2f(
            speedMeterXRay.getProjectionTVal(speedMeterTopLeft+JGTL::Vector2<int>(69,0)),
            speedMeterYRay.getProjectionTVal(speedMeterTopLeft+JGTL::Vector2<int>(0,67))
            ); 
        glVertex3f(speedMeterTopLeft.x+69, speedMeterTopLeft.y+67, 0);

        for(int a=0;a<int(240*speedPercent);a++)
        {
            float angle = (a-30)*M_PI/180.0f;
            float dist = 68;

            int x = cosf(angle)*-1*dist;
            int y = sinf(angle)*-1*dist;

            glTexCoord2f(
                speedMeterXRay.getProjectionTVal(speedMeterTopLeft+JGTL::Vector2<int>(69+x,0)),
                speedMeterYRay.getProjectionTVal(speedMeterTopLeft+JGTL::Vector2<int>(0,67+y))
                ); 
            glVertex3f(speedMeterTopLeft.x+69+x, speedMeterTopLeft.y+67+y, 0);
        }
        glEnd();
    }

    glColor3f(1,1,1);
    glEnable(GL_DEPTH_TEST);

    glDisable(GL_TEXTURE_2D);
}

int World::getTrackHeight(int x)
{
    for(int a=1;a<(int)trackHeights.size();a++)
    {
        if(x<trackHeights[a].x)
        {
            return int( trackHeights[a-1].y + (float(x-trackHeights[a-1].x)/(trackHeights[a].x-trackHeights[a-1].x))*(trackHeights[a].y-trackHeights[a-1].y)   );
        }
    }

    return trackHeights[trackHeights.size()-1].y;
}

float World::getTrackAngle(int x)
{
    for(int a=1;a<(int)trackHeights.size();a++)
    {
        if(x<trackHeights[a].x)
        {
            return atan2f(
                trackHeights[a].x-trackHeights[a-1].x,
                trackHeights[a].y-trackHeights[a-1].y
                ) - M_PI_2;
        }
    }

    throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
}

void World::addDesign(JGTL::Vector2<int> loc,DesignType designType,int arg)
{
    switch(designType)
    {
    case SMALL_BUMP:
        {
            float curHeight = getTrackHeight(loc.x);
            addDirtBump(JGTL::Vector2<int>(loc.x,curHeight),20,5);
        }
        break;
    case MID_BUMP:
        {
            float curHeight = getTrackHeight(loc.x);
            addDirtBump(JGTL::Vector2<int>(loc.x,curHeight),400,100);
        }
        break;
    case LARGE_BUMP:
        {
            float curHeight = getTrackHeight(loc.x);
            addDirtBump(JGTL::Vector2<int>(loc.x,curHeight),1000,250);
        }
        break;
    case SHALLOW_BUMP:
        {
            float curHeight = getTrackHeight(loc.x);
            addDirtBump(JGTL::Vector2<int>(loc.x,curHeight),1000,100);
        }
        break;
    case STEEP_BUMP:
        {
            float curHeight = getTrackHeight(loc.x);
            addDirtBump(JGTL::Vector2<int>(loc.x,curHeight),400,100);
        }
        break;
    case JUMP:
        {
            float curHeight = getTrackHeight(loc.x);
            addDirtJump(JGTL::Vector2<int>(loc.x,curHeight),500,200);
        }
        break;
    case ANTI_JUMP:
        {
            float curHeight = getTrackHeight(loc.x);
            addAntiDirtJump(JGTL::Vector2<int>(loc.x,curHeight),500,200);
        }
        break;
    case SUPER_JUMP:
        {
            //JJG: Should we do a super jump?
        }
        break;
    }
}

bool World::checkNewObstacle(JGTL::Vector2<int> loc,const string &obstacleName)
{
    if(obstacleDefinitionMap.find(obstacleName)!=obstacleDefinitionMap.end())
    {
        shared_ptr<ObstacleDefinition> od = obstacleDefinitionMap.find(obstacleName)->second;

        if(loc.y + od->zWidth/100 > 5)
        {
            return false;
        }

        JGTL::Range<float> obsRange(
            loc.x + od->xRange.low,
            loc.x + od->xRange.high
            );
        for(int a=0;a<(int)obstacles.size();a++)
        {
            shared_ptr<ObstacleDefinition> od2 = obstacleDefinitionMap.find(obstacles[a]->definition->name)->second;
            //Check if they overlap in z

            if(JGTL::Range<float>(loc.y,loc.y+od->zWidth/100-1).isOverlapping(
                JGTL::Range<float>(obstacles[a]->positionXZ.y,obstacles[a]->positionXZ.y+od2->zWidth/100-1)
                )==false
                )
            {
                continue;
            }

            JGTL::Range<float> obsRange2(
                obstacles[a]->positionXZ.x + od2->xRange.low,
                obstacles[a]->positionXZ.x + od2->xRange.high
                );
            if(obsRange.isOverlapping(obsRange2))
            {
                return false;
            }
        }
        for(int a=0;a<(int)trackHeights.size();a++)
        {
            if(obsRange.containsPoint(trackHeights[a].x))
            {
                return false;
            }
            if(a)
            {
                JGTL::Range<float> trackRange(
                    trackHeights[a-1].x,
                    trackHeights[a].x
                    );
                if(obsRange.isOverlapping(trackRange))
                {
                    if(trackHeights[a-1].y != trackHeights[a].y)
                    {
                        return false;
                    }
                }
            }
        }
        return true;
    }
    return false;
}

void World::addObstacle(JGTL::Vector2<int> loc,const string &obstacleName)
{
    if(checkNewObstacle(loc,obstacleName)==false)
    {
        throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
    }

    if(obstacleDefinitionMap.find(obstacleName)!=obstacleDefinitionMap.end())
    {
        shared_ptr<ObstacleDefinition> od = obstacleDefinitionMap.find(obstacleName)->second;
        vector<shared_ptr<sf::Sprite> > sprites;
        for(int a=0;a<od->imageZPairs.size();a++)
        {
            shared_ptr<sf::Sprite> sprite(new sf::Sprite(od->imageZPairs[a].first));
            addSprite(sprite,(loc.y*100+od->imageZPairs[a].second)*10000);
            sprite->SetOrigin(od->spriteCenter.x,od->spriteCenter.y);
            sprites.push_back(sprite);
        }

        shared_ptr<StaticObstacle> obs(new StaticObstacle(sprites,loc,od));
        obstacles.push_back(obs);
    }
}

void World::deleteObstacle(shared_ptr<StaticObstacle> obs)
{
    for(int a=0;a<obstacles.size();a++)
    {
        if(obstacles[a]==obs)
        {
            obstacles.erase(obstacles.begin()+a);
            break;
        }
    }

    for(int a=0;a<obs->sprites.size();a++)
    {
        removeSprite(obs->sprites[a]);
    }
}

vector<JGTL::Vector2<int> > getSplinePoints(
                        const JGTL::Vector2<int> &v1,
                        const JGTL::Vector2<int> &v1_plus,
                        const JGTL::Vector2<int> &v2_minus,
                        const JGTL::Vector2<int> &v2,
                        int numPoints
                        )
{
    int A = v2.x - 3*v2_minus.x + 3*v1_plus.x - v1.x;
    int B = 3*v2_minus.x - 6*v1_plus.x + 3*v1.x;
    int C = 3*v1_plus.x - 3*v1.x;
    int D = v1.x;

    int E = v2.y - 3*v2_minus.y + 3*v1_plus.y - v1.y;
    int F = 3*v2_minus.y - 6*v1_plus.y + 3*v1.y;
    int G = 3*v1_plus.y - 3*v1.y;
    int H = v1.y;

    vector<JGTL::Vector2<int> > retval;
    for(int a=0;a<numPoints;a++)
    {
        float t = a/float(numPoints-1);

        retval.push_back(
            JGTL::Vector2<int>(
            A*t*t*t + B*t*t + C*t + D,
            E*t*t*t + F*t*t + G*t + H
            )
            );
    }
    return retval;
}

void World::addDirtJump(
                        const JGTL::Vector2<int> &loc,
                        float width,
                        float height
                        )
{
    JGTL::Vector2<int> loc1a(loc.x,loc.y);
    JGTL::Vector2<int> loc1b(loc.x+width/8.0f,loc.y);

    JGTL::Vector2<int> loc2a(loc.x+width*4.0f/8.0f,loc.y-height);
    JGTL::Vector2<int> loc2b(loc.x+width*5.0f/8.0f,loc.y-height);
    JGTL::Vector2<int> loc2c(loc.x+width*6.0f/8.0f,loc.y-height);

    JGTL::Vector2<int> loc3a(loc.x+width*7.0f/8.0f,loc.y);
    JGTL::Vector2<int> loc3b(loc.x+width,loc.y);

    {
        vector<JGTL::Vector2<int> > pts = getSplinePoints(loc1a,loc1b,loc2a,loc2b,10);
        for(int a=0;a<(int)pts.size();a++)
        {
            addTrackHeight(pts[a]);
        }
    }
    {
        vector<JGTL::Vector2<int> > pts = getSplinePoints(loc2b,loc2c,loc3a,loc3b,10);
        for(int a=0;a<(int)pts.size();a++)
        {
            addTrackHeight(pts[a]);
        }
    }

    trackDirty=true;
}

void World::addAntiDirtJump(
                        const JGTL::Vector2<int> &loc,
                        float width,
                        float height
                        )
{
    JGTL::Vector2<int> loc1a(loc.x,loc.y);
    JGTL::Vector2<int> loc1b(loc.x+width/8.0f,loc.y);

    JGTL::Vector2<int> loc2a(loc.x+width*2.0f/8.0f,loc.y-height);
    JGTL::Vector2<int> loc2b(loc.x+width*3.0f/8.0f,loc.y-height);
    JGTL::Vector2<int> loc2c(loc.x+width*4.0f/8.0f,loc.y-height);

    JGTL::Vector2<int> loc3a(loc.x+width*7.0f/8.0f,loc.y);
    JGTL::Vector2<int> loc3b(loc.x+width,loc.y);

    {
        vector<JGTL::Vector2<int> > pts = getSplinePoints(loc1a,loc1b,loc2a,loc2b,10);
        for(int a=0;a<(int)pts.size();a++)
        {
            addTrackHeight(pts[a]);
        }
    }
    {
        vector<JGTL::Vector2<int> > pts = getSplinePoints(loc2b,loc2c,loc3a,loc3b,10);
        for(int a=0;a<(int)pts.size();a++)
        {
            addTrackHeight(pts[a]);
        }
    }

    trackDirty=true;
}

void World::addDirtBump(
                        const JGTL::Vector2<int> &loc,
                        float width,
                        float height
                        )
{
    JGTL::Vector2<int> loc1a(loc.x,loc.y);
    JGTL::Vector2<int> loc1b(loc.x+width/8.0f,loc.y);

    JGTL::Vector2<int> loc2a(loc.x+width*3.0f/8.0f,loc.y-height);
    JGTL::Vector2<int> loc2b(loc.x+width/2.0f,loc.y-height);
    JGTL::Vector2<int> loc2c(loc.x+width*5.0f/8.0f,loc.y-height);

    JGTL::Vector2<int> loc3a(loc.x+width*7.0f/8.0f,loc.y);
    JGTL::Vector2<int> loc3b(loc.x+width,loc.y);

    {
        vector<JGTL::Vector2<int> > pts = getSplinePoints(loc1a,loc1b,loc2a,loc2b,10);
        for(int a=0;a<(int)pts.size();a++)
        {
            addTrackHeight(pts[a]);
        }
    }
    {
        vector<JGTL::Vector2<int> > pts = getSplinePoints(loc2b,loc2c,loc3a,loc3b,10);
        for(int a=0;a<(int)pts.size();a++)
        {
            addTrackHeight(pts[a]);
        }
    }

    trackDirty=true;
}

void World::addTrackHeight(const JGTL::Vector2<int> &loc)
{
    for(int a=0;a<trackHeights.size();a++)
    {
        if(trackHeights[a].x == loc.x)
        {
            trackHeights[a].y = loc.y;
            trackDirty=true;
            return;
        }
        else if(trackHeights[a].x > loc.x)
        {
            trackHeights.insert(
                trackHeights.begin()+a,
                loc
                );
            trackDirty=true;
            return;
        }
    }
}

const sf::Image* World::getImageFromName(const string &name)
{
    map<string,sf::Image>::iterator it = nameImageMap.find(name);
    if(it==nameImageMap.end())
    {
        sf::Image img;
        img.LoadFromFile(name);
        nameImageMap[name] = img;
        return &(nameImageMap.find(name)->second);
    }
    else
    {
        return &(it->second);
    }
}

void World::saveTrack(const string &filename)
{
    ofstream outfile(filename.c_str());

    outfile << int(obstacles.size()) << endl;
    for(int a=0;a<(int)obstacles.size();a++)
    {
        outfile << obstacles[a]->definition->name << ' ';
        outfile << obstacles[a]->positionXZ << endl;
    }

    outfile << int(trackHeights.size()) << endl;
    for(int a=0;a<(int)trackHeights.size();a++)
    {
        JGTL::Vector2<int> trackHeight = trackHeights[a];
        if(trackHeight.x == TRACK_LENGTH)
        {
            trackHeight.x = trackHeights[a-1].x + 2000;
        }
        outfile << trackHeight << endl;
    }
}

void World::loadTrack(const string &filename)
{
    ifstream infile(filename.c_str());

    clearTrack();

    int obstacleCount;
    infile >> obstacleCount;
    int obstacleType;
    string obstacleTypeName;
    JGTL::Vector2<int> loc;
    for(int a=0;a<obstacleCount;a++)
    {
        infile >> obstacleTypeName;
        infile >> loc;
        addObstacle(loc,obstacleTypeName);
    }

    int trackHeightCount;
    infile >> trackHeightCount;

    if(gameMode!=GAME_MODE_EDITOR)
        TRACK_LENGTH=0;
    else
        TRACK_LENGTH = MAX_TRACK_LENGTH;

    for(int a=0;a<trackHeightCount;a++)
    {
        infile >> loc;
        if(gameMode!=GAME_MODE_EDITOR)
            TRACK_LENGTH = max(TRACK_LENGTH,loc.x);

        if(gameMode!=GAME_MODE_EDITOR && a>0 && a<trackHeightCount-1 && loc.y != trackHeights.back().y)
        {
            vector<JGTL::Vector2<int> > pts = getSplinePoints(
                trackHeights.back(),
                trackHeights.back()+JGTL::Vector2<int>(min( (loc.x-trackHeights.back().x)/4 ,100),0),
                loc-JGTL::Vector2<int>(min( (loc.x-trackHeights.back().x)/4 ,100),0),
                loc,
                10);

            //This loop stats at '1' to avoid duplicating trackHeights[a-1]
            for(int b=1;b<pts.size();b++)
            {
                trackHeights.push_back(pts[b]);
            }
        }
        else if(a+1==trackHeightCount)
        {
            trackHeights.push_back(JGTL::Vector2<int>(TRACK_LENGTH,loc.y));
        }
        else
        {
            trackHeights.push_back(loc);
        }
    }

    generateTerrain();
}

bool World::hasOtherBike(JGTL::Vector3<int> position,int IDToSkip,bool skipY)
{
    for(int a=0;a<tanks.size();a++)
    {
        if(tanks[a]->ID==IDToSkip)
            continue;

        if( abs(tanks[a]->position.x-position.x)<=100 &&
            (skipY||abs(tanks[a]->position.y-position.y)<=150) &&
            abs(tanks[a]->position.z-position.z)<=BIKE_WIDTH
            )
        {
            return true;
        }
    }
    return false;
}

shared_ptr<StaticObstacle> World::getObstacleAtLocation(JGTL::Range<int> bikeXRange,int lane)
{
    //cout << "***" << endl;
    //cout << x << ' ' << lane << endl;
    for(int a=0;a<(int)obstacles.size();a++)
    {
        //cout << obstacles[a].positionXZ.y << ' ' << obstacles[a].positionXZ.y+obstacleDefinitionMap[obstacles[a].type].width/100 << ' ' << obstacleDefinitionMap[obstacles[a].type].xRange << endl;
        if(
            obstacles[a]->positionXZ.y<=lane &&
            obstacles[a]->positionXZ.y+obstacles[a]->definition->zWidth/100>lane &&
            obstacles[a]->definition->xRange.isOverlapping(bikeXRange-obstacles[a]->positionXZ.x)
            )
        {
            return obstacles[a];
        }
    }
    //cout << "***" << endl;

    return shared_ptr<StaticObstacle>();
}

void World::postSprite(shared_ptr<sf::Sprite> sprite)
{
    for(
        multimap<int,shared_ptr<sf::Sprite> >::iterator it2 = depthSpriteMapGUI.begin();
        it2 != depthSpriteMapGUI.end();
        it2++
    )
    {
        if(it2->second==sprite)
        {
            depthSpriteMapGUI.erase(it2);
            break;
        }
    }
    depthSpriteMapGUI.insert(pair<int,shared_ptr<sf::Sprite> >(11,sprite));
    spriteDisplayTimeGUI[sprite] = 3000;
}
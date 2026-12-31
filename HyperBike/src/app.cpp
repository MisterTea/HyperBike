#include "precomp.h"

#include <iostream>
#include <guichan.hpp>
#include <guichan/sfml.hpp>

#include "miniwget.h"
#include "miniupnpc.h"
#include "upnpcommands.h"
#include "upnperrors.h"

#include "app.h"
#include "world.h"
#include "tankvehicle.h"
#include "Profile.h"
#include "ConnectionManager.h"
#include "PostProcessing.h"

sf::RenderWindow *app = NULL;
int SCREEN_WIDTH = 1024;
int SCREEN_HEIGHT = 768;

map<string,vector<sf::SoundBuffer> > soundBufferMap;
map<string,sf::Sound> soundLoopMap;

vector<string> trackFiles;

World *world = NULL;
bool quit=false;

gcn::TextField* loadSaveTextField;

//start of guichan example

gcn::SFMLInput* input;
gcn::SFMLGraphics* graphics;
gcn::SFMLImageLoader* imageLoader;

gcn::Gui* gui;
gcn::Container* top;
gcn::Container* multiplayerMenuTop;
gcn::SFMLFont* font;

gcn::Container* mainMenuTop;
gcn::IconButton* practiceButton;
gcn::IconButton* quickRaceButton;
gcn::IconButton* replayButton;
gcn::IconButton* singlePlayerButton;
gcn::IconButton* multiplayerButton;
gcn::IconButton* editorButton;
gcn::IconButton* optionsButton;
gcn::IconButton* campaignButton;
gcn::IconButton* quitButton;

gcn::Container* singlePlayerTop;
gcn::Button* returnToMainMenu;
gcn::Button* exitToDesktop;

gcn::Label* cashLabel;

gcn::IconButton* handlingUpgradeIcon;
gcn::Label* handlingCostLabel;
gcn::IconButton* accelerationUpgradeIcon;
gcn::Label* accelerationCostLabel;
gcn::IconButton* topSpeedUpgradeIcon;
gcn::Label* topSpeedCostLabel;
gcn::IconButton* tractionUpgradeIcon;
gcn::Label* tractionCostLabel;
gcn::IconButton* turboUpgradeIcon;
gcn::Label* turboCostLabel;

gcn::Container* circuitTop;
gcn::Label* standingsHeaderLabel;
gcn::Label* standingsLabel;
gcn::Button* playNextMatch;
gcn::Button* forfeitCircuit;

gcn::Container* chooseCircuitTop;
gcn::Label* chooseCircuitLabel;

gcn::Container* selectProfileTop;
gcn::TextField* newProfileName;
gcn::ListBox* profileList;
vector<string> profileFiles;
class ProfileListModel: public gcn::ListModel
{
public:
    std::string getElementAt(int i)
    {
        return profileFiles[i];
    }

    int getNumberOfElements()
    {
        return profileFiles.size();
    }
};
ProfileListModel profileListModel;
gcn::Button* newProfileButton;
gcn::Button* chooseProfileButton;

gcn::Container* askPracticeTop;
gcn::Label* askPracticeLabel;
gcn::Button* yesPracticeButton;
gcn::Button* noPracticeButton;

class TrackListModel: public gcn::ListModel
{
public:
    std::string getElementAt(int i)
    {
        if(i==0)
        {
            return "(Default)";
        }
        else
        {
            return trackFiles[i-1];
        }
    }

    int getNumberOfElements()
    {
        return 1+trackFiles.size();
    }
};
TrackListModel trackListModel;
gcn::ListBox* trackList;

gcn::Icon* backgroundIcon;
gcn::Label* pleaseWaitLabel;

gcn::TextField* connectToField = NULL;
gcn::Button* connectButton = NULL;
gcn::Button* hostButton = NULL;
gcn::Button* startButton = NULL;

gcn::Container* optionsTop;

gcn::TabbedArea* optionsArea;
gcn::Container* gameplayContainer;
gcn::Button* exitOptionsButton;
gcn::Slider* numBikesSlider;
gcn::Label* numBikesLabel;
gcn::Label* numBikesNumberLabel;

gcn::Label* firstPracticeMessageLabel;
int firstPracticeStage=0;

vector<gcn::Widget*> globalScopeWidgets;

map<string,OptionType > options,oldOptions;

GameMode gameMode = GAME_MODE_MAIN_MENU;
GameMode nextGameMode = GAME_MODE_MAIN_MENU;

int runGame();
void handleEvents();

boost::mutex masterMutex;

boost::asio::io_context *io_service = NULL;
tcp::socket *mySocket = NULL;
udp::socket *portCheckSocket = NULL;
char portCheckData[1024];
bool connectionFailed;
bool connectionSucceeded;
udp::endpoint portCheckSenderEndpoint;
time_t connectTime;

set<sf::Key::Code> keysDown;
set<pair<unsigned int,unsigned int> > buttonsDown;
set<pair<unsigned int, pair<unsigned int,bool> > > axisDown;

map<sf::Key::Code,InputType> keyInputMap;
map<pair<unsigned int,unsigned int> ,InputType> buttonInputMap;
map<pair<unsigned int, pair<unsigned int,bool> >, InputType > axisInputMap;

vector< pair<string,double> > randomNames;

vector<sf::Image*> particleImages;
map<string,SPK::Model*> particleModels;
map<string,SPK::SphericEmitter*> particleEmitters;
map<string,SPK::SFML::SFMLSystem*> particleBaseSystems;
SPK::Vector3D particleGravity(0.0f,980.0f,0.0f);

sf::Image *worldMapImage;

bool ignoreMouseInput=false;

shared_ptr<Profile> currentProfile;

WorldInput gameInput;

const string &getRandomName(double d)
{
    for(int a=0;a<randomNames.size();a++)
    {
        if(randomNames[a].second>d)
        {
            return randomNames[a].first;
        }
    }

    throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
}

JGTL::Random *RNG = NULL;

void gotServerHandshake(const boost::system::error_code& error,
      size_t bytes_recvd)
  {
    if (!error && bytes_recvd > 0)
    {
        cout << "HANDSHAKE SUCCEEDED\n";
        connectionSucceeded = true;
    }
    else
    {
        cout << "HANDSHAKE FAILED\n";
        connectionFailed = true;
    }
  }

void onMasterServerConnect(const boost::system::error_code& error,
      const tcp::endpoint&)
  {
    if (!error)
    {
        //We are now connected to the server
        //Wait for a UDP packet on port 5807
        cout << "Waiting for handshake from server...\n";
        portCheckSocket = new udp::socket(*io_service,udp::endpoint(udp::v4(),6807));
        portCheckSocket->async_receive_from(
            boost::asio::buffer(portCheckData, 1024), portCheckSenderEndpoint,
            boost::bind(gotServerHandshake, 
            boost::asio::placeholders::error,
            boost::asio::placeholders::bytes_transferred));

        /*
      boost::asio::async_read(socket_,
          boost::asio::buffer(read_msg_.data(), chat_message::header_length),
          boost::bind(&chat_client::handle_read_header, this,
            boost::asio::placeholders::error));
            */
    }
    else
    {
        cout << "Connection to server failed\n";
        connectionFailed = true;
    }
  }


extern "C"
{
extern void
RemoveRedirect(struct UPNPUrls * urls,
               struct IGDdatas * data,
			   const char * eport,
			   const char * proto);

extern void SetRedirectAndTest(struct UPNPUrls * urls,
                               struct IGDdatas * data,
							   const char * iaddr,
							   const char * iport,
							   const char * eport,
                               const char * proto);

extern void DisplayInfos(struct UPNPUrls * urls,
                         struct IGDdatas * data);

extern void ListRedirections(struct UPNPUrls * urls,
                             struct IGDdatas * data);
}

void beginConnectToMasterServer()
{
    boost::mutex::scoped_lock lock(masterMutex);

#if 0
#ifdef WIN32
	WSADATA wsaData;
	int nResult = WSAStartup(MAKEWORD(2,2), &wsaData);
	if(nResult != NO_ERROR)
	{
		fprintf(stderr, "WSAStartup() failed.\n");
		return -1;
	}
#endif
#endif

    connectionFailed = connectionSucceeded = false;
    io_service = new boost::asio::io_context();

    tcp::resolver resolver(*io_service);
#if FAKE_MASTER_SERVER
    auto endpoints = resolver.resolve("127.0.0.1", "6806");
#else
	UPNPDev * devlist = 0;
	char lanaddr[64];	/* my ip address on the LAN */
	const char * multicastif = 0;
	const char * minissdpdpath = 0;
	int retcode = 0;
    int i;

	if( (devlist = upnpDiscover(2000, multicastif, minissdpdpath, 0)))
	{
		struct UPNPDev * device;
		struct UPNPUrls urls;
		struct IGDdatas data;
		if(devlist)
		{
			printf("List of UPNP devices found on the network :\n");
			for(device = devlist; device; device = device->pNext)
			{
				printf(" desc: %s\n st: %s\n\n",
					   device->descURL, device->st);
			}
		}
		i = 1;
		if( (i = UPNP_GetValidIGD(devlist, &urls, &data, lanaddr, sizeof(lanaddr))))
		{
			switch(i) {
			case 1:
				printf("Found valid IGD : %s\n", urls.controlURL);
				break;
			case 2:
				printf("Found a (not connected?) IGD : %s\n", urls.controlURL);
				printf("Trying to continue anyway\n");
				break;
			case 3:
				printf("UPnP device found. Is it an IGD ? : %s\n", urls.controlURL);
				printf("Trying to continue anyway\n");
				break;
			default:
				printf("Found device (igd ?) : %s\n", urls.controlURL);
				printf("Trying to continue anyway\n");
			}
			printf("Local LAN ip address : %s\n", lanaddr);
			#if 0
			printf("getting \"%s\"\n", urls.ipcondescURL);
			descXML = miniwget(urls.ipcondescURL, &descXMLsize);
			if(descXML)
			{
				/*fwrite(descXML, 1, descXMLsize, stdout);*/
				free(descXML); descXML = NULL;
			}
			#endif

            RemoveRedirect(&urls, &data,
                            "6807", "UDP");
	        SetRedirectAndTest(&urls, &data,
	                   lanaddr, "6807",
					   "6807", "UDP");
			DisplayInfos(&urls, &data);
			ListRedirections(&urls, &data);
        }
    }

    auto endpoints = resolver.resolve("ucfpawn.homelinux.com", "6806");
#endif

    mySocket = new tcp::socket(*io_service);

    boost::asio::async_connect(*mySocket, endpoints, boost::bind(onMasterServerConnect,
          boost::asio::placeholders::error, boost::asio::placeholders::endpoint));

    //boost::thread t(boost::bind(&boost::asio::io_service::run, io_service));
}

void startMultiplayerGame()
{
    mainMenuTop->setVisible(false);
    backgroundIcon->setVisible(false);
    nextGameMode = GAME_MODE_MULTIPLAYER;

	// Create world
    gameInput.numHumanPlayers = 0;
    gameInput.gameMode = nextGameMode;

    gameInput.playerCount=rakPeer->NumberOfConnections()+1;
    vector<RakNet::RakNetGUID> guids;
    guids.push_back(rakPeer->GetMyGUID());
    for(int a=0;a<rakPeer->NumberOfConnections();a++)
    {
        guids.push_back(rakPeer->GetGUIDFromIndex(a));
    }
    sort(guids.begin(),guids.end());

    for(int a=0;a<(int)guids.size();a++)
    {
        gameInput.humanPlayers[gameInput.numHumanPlayers++] = 1;
        if(guids[a]==rakPeer->GetMyGUID())
        {
            gameInput.playerBikeIndex = a;
            strcpy(gameInput.playerNames[a],"PLAYER");
        }
        else
        {
            strcpy(gameInput.playerNames[a],"NetworkPlayer");
        }
    }

    if(gameInput.playerBikeIndex == -1)
    {
        throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
    }
    gameInput.latency = 5;
    gameInput.numLaps = 3;
    gameInput.currentTrack="";
}

class MainMenuButtonListener : public gcn::MouseListener
{
    void mouseReleased(gcn::MouseEvent& mouseEvent)
    {
        if(mouseEvent.getSource()==practiceButton)
        {
            nextGameMode = GAME_MODE_PRACTICE;

	        // Create world
            gameInput.numHumanPlayers = 0;
            gameInput.gameMode = nextGameMode;
            gameInput.currentTrack="";

            gameInput.playerCount=1;
            strcpy(gameInput.playerNames[0],"Player");
            gameInput.playerBikeIndex = 0;
            gameInput.humanPlayers[gameInput.numHumanPlayers++] = 0;

            if(gameInput.playerBikeIndex == -1)
            {
                throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
            }
            gameInput.latency = 5;
            gameInput.numLaps = 3;
        }
        if(mouseEvent.getSource()==replayButton)
        {
            nextGameMode = GAME_MODE_REPLAY;

            gameInput.gameMode = nextGameMode;
        }
        if(mouseEvent.getSource()==quickRaceButton)
        {
            nextGameMode = GAME_MODE_SINGLEPLAYER;

	        // Create world
            gameInput.numHumanPlayers = 0;
            gameInput.currentTrack="";
            gameInput.gameMode = nextGameMode;

            gameInput.playerCount=options["NumBikes"].getValue<int>();
            for(int a=0;a<gameInput.playerCount;a++)
            {
                strcpy(gameInput.playerNames[a],getRandomName(RNG->getDouble()).c_str());
            }
            gameInput.playerBikeIndex = gameInput.playerCount/2;
            gameInput.humanPlayers[gameInput.numHumanPlayers++] = gameInput.playerBikeIndex;
            strcpy(gameInput.playerNames[gameInput.playerCount/2],"PLAYER");

            if(gameInput.playerBikeIndex == -1)
            {
                throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
            }
            gameInput.latency = 5;
            gameInput.numLaps = 3;
        }
        if(mouseEvent.getSource()==singlePlayerButton)
        {
            mainMenuTop->setVisible(false);
            selectProfileTop->setVisible(true);
        }
        if(mouseEvent.getSource()==multiplayerButton)
        {
            if(!io_service)
            {
                pleaseWaitLabel->setVisible(true);

                for(int a=0;a<5;a++)
                {
                    app->Clear();

                    gui->logic();

                    glEnable(GL_TEXTURE_2D);
                    glDisable(GL_DEPTH_TEST);
                    gui->draw();

                    //app->Display();
                    postProcessing->run();
                }
                beginConnectToMasterServer();
            }
            connectTime = time(NULL);
            //nextGameMode = GAME_MODE_MULTIPLAYER;
        }
        if(mouseEvent.getSource()==editorButton)
        {
            gameInput.gameMode = GAME_MODE_EDITOR;
            gameInput.numHumanPlayers = 0;
            gameInput.playerCount = 0;
            gameInput.latency = 5;
            gameInput.numLaps = 3;

            nextGameMode = GAME_MODE_EDITOR;
        }
        if(mouseEvent.getSource()==quitButton)
        {
            nextGameMode = GAME_MODE_QUIT;
        }
        if(mouseEvent.getSource()==optionsButton)
        {
            optionsTop->setVisible(true);
            mainMenuTop->setVisible(false);
        }
        if(mouseEvent.getSource()==exitOptionsButton)
        {
            optionsTop->setVisible(false);
            mainMenuTop->setVisible(true);
        }
        if(mouseEvent.getSource()==chooseProfileButton)
        {
            if(profileList->getSelected()==-1)
            {
            }
            else
            {
                string profileName = profileFiles[profileList->getSelected()];
                currentProfile = shared_ptr<Profile>(new Profile(string("Profiles/")+profileName+string(".pfl"),profileName));
            }
            selectProfileTop->setVisible(false);
            if(currentProfile->trackRecords.size()==0)
            {
                askPracticeTop->setVisible(true);
            }
            else
            {
                singlePlayerTop->setVisible(true);
            }
        }
        if(mouseEvent.getSource()==newProfileButton)
        {
            if(newProfileName->getText().length())
            {
                currentProfile = shared_ptr<Profile>(new Profile(string("Profiles/")+newProfileName->getText()+string(".pfl"),newProfileName->getText()));
                currentProfile->save();
                selectProfileTop->setVisible(false);
                askPracticeTop->setVisible(true);
            }
        }
        if(mouseEvent.getSource()==yesPracticeButton)
        {
            askPracticeTop->setVisible(false);
            firstPracticeMessageLabel->setVisible(true);
            firstPracticeMessageLabel->setCaption("Hold the accelerate button (default 'X') to move forward");
            firstPracticeStage=1;
            nextGameMode = GAME_MODE_PRACTICE;

            gameInput.currentTrack="PracticeTrack";
	        // Create world
            gameInput.numHumanPlayers = 0;
            gameInput.gameMode = nextGameMode;

            gameInput.playerCount=1;
            strcpy(gameInput.playerNames[0],"Player");
            gameInput.playerBikeIndex = 0;
            gameInput.humanPlayers[gameInput.numHumanPlayers++] = 0;

            if(gameInput.playerBikeIndex == -1)
            {
                throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
            }
            gameInput.latency = 5;
            gameInput.numLaps = 3;
        }
        if(mouseEvent.getSource()==noPracticeButton)
        {
            askPracticeTop->setVisible(false);
            singlePlayerTop->setVisible(true);
        }

        
    }
};
MainMenuButtonListener mainMenuButtonListener;

class SinglePlayerButtonListener : public gcn::MouseListener
{
    void mouseReleased(gcn::MouseEvent& mouseEvent)
    {
        if(mouseEvent.getSource()==playNextMatch)
        {
            nextGameMode = GAME_MODE_SINGLEPLAYER;

            gameInput.currentTrack = currentProfile->currentCircuit->trackNames[currentProfile->circuitTrackIndex];

	        // Create world
            gameInput.numHumanPlayers = 1;
            gameInput.playerBikeIndex = -1;
            gameInput.gameMode = nextGameMode;

            gameInput.playerCount=currentProfile->playerPoints.size();
            for(int a=0;a<gameInput.playerCount;a++)
            {
                strcpy(gameInput.playerNames[a],currentProfile->playerPoints[a].first.c_str());
                if(currentProfile->playerPoints[a].first==currentProfile->playerName)
                {
                    gameInput.playerBikeIndex=a;
                }
            }
            gameInput.humanPlayers[0] = gameInput.playerBikeIndex;

            if(gameInput.playerBikeIndex == -1)
            {
                throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
            }
            gameInput.latency = 5;
            gameInput.numLaps = 3;
        }
        if(mouseEvent.getSource()==forfeitCircuit)
        {
            currentProfile->currentCircuit.reset();
        }
        if(mouseEvent.getSource()==returnToMainMenu)
        {
            singlePlayerTop->setVisible(false);
            currentProfile.reset();
            mainMenuTop->setVisible(true);
        }
        if(mouseEvent.getSource()==exitToDesktop)
        {
            quit=true;
        }
    }
};
SinglePlayerButtonListener singlePlayerButtonListener;

class LobbyButtonListener : public gcn::MouseListener
{
    void mouseReleased(gcn::MouseEvent& mouseEvent)
    {
        if(mouseEvent.getSource()==connectButton)
        {
            initConnectionManager(connectToField->getText());
        }
        if(mouseEvent.getSource()==hostButton)
        {
            initConnectionManager("");

            startButton->setVisible(true);
        }
        if(mouseEvent.getSource()==startButton)
        {
            startMultiplayerGame();
            char buf[1];
            buf[0] = ID_BEGIN_GAME;
            rakPeer->Send(buf,1,HIGH_PRIORITY,RELIABLE_ORDERED,0,RakNet::UNASSIGNED_SYSTEM_ADDRESS,true);
        }
    }
};
LobbyButtonListener lobbyButtonListener;

bool init()
{
    options["NumBikes"] = OptionType(20);
    options["Landscape"] = string("motocross1");
    ifstream infile("data/Options.dat");
    if(infile.fail()==false)
    {
        string key,dataType,data;
        while(true)
        {
            infile >> key >> dataType >> data;
            if(infile.eof())
            {
                break;
            }
            if(dataType==string("string"))
            {
                options[key] = OptionType(data);
            }
            if(dataType==string("double"))
            {
                options[key] = OptionType(JGTL::stringTo<double>(data));
            }
            if(dataType==string("int"))
            {
                options[key] = OptionType(JGTL::stringTo<int>(data));
            }
        }
    }

    RNG = new JGTL::Random(123);

    {
        ifstream infile("data/RandomNames.dat");

        string name;
        double rouletteWheel;
        randomNames.reserve(1000);
        while(true)
        {
            infile >> name >> rouletteWheel;
            if(infile.eof())
            {
                break;
            }
            randomNames.push_back(pair<string,double>(name,rouletteWheel));
        }
    }

    keyInputMap[sf::Key::E] = INPUT_ROTOR_RAGDOLL;
    keyInputMap[sf::Key::C] = INPUT_BAIL;
    keyInputMap[sf::Key::L] = INPUT_REWIND_WORLD;
    keyInputMap[sf::Key::S] = INPUT_BEGIN_STUNT;
    keyInputMap[sf::Key::X] = INPUT_INCREASE_GEAR;
    keyInputMap[sf::Key::Z] = INPUT_DECREASE_GEAR;
    keyInputMap[sf::Key::Space] = INPUT_ENABLE_BOOST;
    keyInputMap[sf::Key::Left] = INPUT_JETS_COUNTER_CLOCKWISE;
    keyInputMap[sf::Key::Right] = INPUT_JETS_CLOCKWISE;
    keyInputMap[sf::Key::Up] = INPUT_CHANGE_LANE_UP;
    keyInputMap[sf::Key::Down] = INPUT_CHANGE_LANE_DOWN;
    keyInputMap[sf::Key::Q] = INPUT_CHANGE_VIEW_UP;
    keyInputMap[sf::Key::W] = INPUT_CHANGE_VIEW_DOWN;
    keyInputMap[sf::Key::LBracket] = INPUT_EDITOR_MOVE_LEFT;
    keyInputMap[sf::Key::RBracket] = INPUT_EDITOR_MOVE_RIGHT;

    buttonInputMap[pair<unsigned int,unsigned int>(0,0)] = INPUT_ROTOR_RAGDOLL;
    buttonInputMap[pair<unsigned int,unsigned int>(0,1)] = INPUT_REWIND_WORLD;
    buttonInputMap[pair<unsigned int,unsigned int>(0,2)] = INPUT_BEGIN_STUNT;
    buttonInputMap[pair<unsigned int,unsigned int>(0,5)] = INPUT_INCREASE_GEAR;
    buttonInputMap[pair<unsigned int,unsigned int>(0,6)] = INPUT_DECREASE_GEAR;
    buttonInputMap[pair<unsigned int,unsigned int>(0,3)] = INPUT_ENABLE_BOOST;
    axisInputMap[pair<unsigned int,pair<unsigned int,bool> >(0, pair<unsigned int,bool>(0,false) )] = INPUT_JETS_COUNTER_CLOCKWISE;
    axisInputMap[pair<unsigned int,pair<unsigned int,bool> >(0, pair<unsigned int,bool>(0,true) )] = INPUT_JETS_CLOCKWISE;
    axisInputMap[pair<unsigned int,pair<unsigned int,bool> >(0, pair<unsigned int,bool>(1,false) )] = INPUT_CHANGE_LANE_UP;
    axisInputMap[pair<unsigned int,pair<unsigned int,bool> >(0, pair<unsigned int,bool>(1,true) )] = INPUT_CHANGE_LANE_DOWN;
    buttonInputMap[pair<unsigned int,unsigned int>(0,7)] = INPUT_CHANGE_VIEW_UP;
    buttonInputMap[pair<unsigned int,unsigned int>(0,8)] = INPUT_CHANGE_VIEW_DOWN;

    app = new sf::RenderWindow(sf::VideoMode(SCREEN_WIDTH, SCREEN_HEIGHT, 32), "Turbocross");
    //app->PreserveOpenGLStates(true);
    app->UseVerticalSync(true);

    postProcessing = new PostProcessing();

    {
        sf::SoundBuffer buf;
        buf.LoadFromFile("Sound/moto_engine_running_2_continuous [LOOP].ogg");
        soundBufferMap["EngineRunning"] = vector<sf::SoundBuffer>();
        soundBufferMap["EngineRunning"].push_back(buf);
    }

    {
        sf::SoundBuffer buf;
        soundBufferMap["Grunt"] = vector<sf::SoundBuffer>();

        buf.LoadFromFile("Sound/Grunt1.wav");
        soundBufferMap["Grunt"].push_back(buf);
        buf.LoadFromFile("Sound/Grunt2.wav");
        soundBufferMap["Grunt"].push_back(buf);
        buf.LoadFromFile("Sound/Grunt3.wav");
        soundBufferMap["Grunt"].push_back(buf);
        buf.LoadFromFile("Sound/Grunt4.wav");
        soundBufferMap["Grunt"].push_back(buf);
    }

	// Inits Particle Engine
    {
        SPK::SFML::SFMLSystem* system = SPK::SFML::SFMLSystem::create();

        SPK::SFML::SFMLQuadRenderer* particleRenderer = SPK::SFML::SFMLQuadRenderer::create();
	    particleRenderer->setTexturingMode(SPK::TEXTURE_2D);
        particleImages.push_back( new sf::Image() );
        particleImages.back()->LoadFromFile("Gfx/Landscapes/motocross1/Dirt.png");
	    particleRenderer->setImage(particleImages.back());
	    particleRenderer->setScale(1,1);
        particleRenderer->setBlendMode(sf::Blend::Alpha);

        SPK::Model* particleModel = SPK::Model::create(
            SPK::FLAG_RED | SPK::FLAG_GREEN | SPK::FLAG_BLUE | SPK::FLAG_ALPHA | SPK::FLAG_SIZE, 
            SPK::FLAG_ALPHA | SPK::FLAG_SIZE
            );
        //particleModel->setParam(SPK::PARAM_RED,0.66f);
        //particleModel->setParam(SPK::PARAM_GREEN,0.66f);
        //particleModel->setParam(SPK::PARAM_BLUE,0.33f);
	    particleModel->setParam(SPK::PARAM_ALPHA,1.0f,0.0f); // constant alpha
	    particleModel->setLifeTime(0.25f,0.25f);
        particleModel->setParam(SPK::PARAM_SIZE,10.0f,2.0f);

	    // Emitter
        SPK::Vector3D emitDirection(-1.0f,-1.0f,0.0f);
        emitDirection.normalize();
        SPK::SphericEmitter* particleEmitter = SPK::SphericEmitter::create(emitDirection,0.5f * M_PI,0);
        particleEmitter->setZone(SPK::Point::create(SPK::Vector3D(0.0f,500.0f,0.0f)));
        particleEmitter->setFlow(100);
        particleEmitter->setForce(200.0f,200.0f);

        // Group
        SPK::Group* particleGroup = SPK::Group::create(particleModel,2100);
        particleGroup->addEmitter(particleEmitter);
        particleGroup->setRenderer(particleRenderer);
        particleGroup->setGravity(particleGravity);
    	
        system->setRenderTarget(app);
        system->addGroup(particleGroup);

        particleModels["Dirt"] = particleModel;
        particleBaseSystems["Dirt"] = system;
    }
    {
        SPK::SFML::SFMLSystem* system = SPK::SFML::SFMLSystem::create();

        SPK::SFML::SFMLQuadRenderer* particleRenderer = SPK::SFML::SFMLQuadRenderer::create();
	    particleRenderer->setTexturingMode(SPK::TEXTURE_2D);
        particleImages.push_back( new sf::Image() );
        particleImages.back()->LoadFromFile("Gfx/Landscapes/motocross1/Dirt.png");
	    particleRenderer->setImage(particleImages.back());
	    particleRenderer->setScale(1,1);
        particleRenderer->setBlendMode(sf::Blend::Alpha);

        SPK::Model* particleModel = SPK::Model::create(
            SPK::FLAG_RED | SPK::FLAG_GREEN | SPK::FLAG_BLUE | SPK::FLAG_ALPHA | SPK::FLAG_SIZE, 
            SPK::FLAG_ALPHA | SPK::FLAG_SIZE
            );
	    particleModel->setParam(SPK::PARAM_ALPHA,1.0f,0.0f); // constant alpha
	    particleModel->setLifeTime(0.25f,0.25f);
        particleModel->setParam(SPK::PARAM_SIZE,10.0f,50.0f);

	    // Emitter
        SPK::Vector3D emitDirection(-1.0f,0.0f,0.0f);
        emitDirection.normalize();
        SPK::SphericEmitter* particleEmitter = SPK::SphericEmitter::create(emitDirection,0.25f * M_PI,0);
        particleEmitter->setZone(SPK::Point::create(SPK::Vector3D(0.0f,500.0f,0.0f)));
        particleEmitter->setFlow(10);
        particleEmitter->setForce(100.0f,100.0f);

        // Group
        SPK::Group* particleGroup = SPK::Group::create(particleModel,2100);
        particleGroup->addEmitter(particleEmitter);
        particleGroup->setRenderer(particleRenderer);
        particleGroup->setGravity(SPK::Vector3D(0.0f,0.0f,0.0f));
    	
        system->setRenderTarget(app);
        system->addGroup(particleGroup);

        particleModels["Engine"] = particleModel;
        particleBaseSystems["Engine"] = system;
    }


    // Sets the update step
    SPK::System::setClampStep(true,0.1f);			// clamp the step to 100 ms
	SPK::System::useAdaptiveStep(0.001f,0.01f);		// use an adaptive step from 1ms to 10ms (1000fps to 100fps)

    imageLoader = new gcn::SFMLImageLoader();
    gcn::Image::setImageLoader(imageLoader);
    graphics = new gcn::SFMLGraphics(*app);
    input = new gcn::SFMLInput();

    font = new gcn::SFMLFont("Font/cheeseburger.ttf", 24);
    gcn::Widget::setGlobalFont(font);

    gui = new gcn::Gui();
    gui->setGraphics(graphics);
    gui->setInput(input);

    top = new gcn::Container();
    globalScopeWidgets.push_back(top);
    top->setOpaque(false);
    top->setDimension(gcn::Rectangle(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT));
    gui->setTop(top);

    printf("LOADING BACKGROUND ICON\n");
    backgroundIcon = new gcn::Icon("Gfx/GUI/background_main_menu.png");
    globalScopeWidgets.push_back(backgroundIcon);
    backgroundIcon->setPosition(0,0);
    backgroundIcon->setSize(SCREEN_WIDTH,SCREEN_HEIGHT);
    top->add(backgroundIcon);

    mainMenuTop = new gcn::Container();
    globalScopeWidgets.push_back(mainMenuTop);
    mainMenuTop->setDimension(gcn::Rectangle(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT));
    mainMenuTop->setOpaque(false);
    mainMenuTop->setVisible(false);
    top->add(mainMenuTop);

    multiplayerMenuTop = new gcn::Container();
    globalScopeWidgets.push_back(multiplayerMenuTop);
    multiplayerMenuTop->setDimension(gcn::Rectangle(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT));
    multiplayerMenuTop->setVisible(false);
    top->add(multiplayerMenuTop);

    pleaseWaitLabel = new gcn::Label("PLEASE WAIT, CONNECTING...");
    globalScopeWidgets.push_back(pleaseWaitLabel);
    pleaseWaitLabel->setPosition(400,400);
    pleaseWaitLabel->setVisible(false);
    top->add(pleaseWaitLabel);

    trackList = new gcn::ListBox(&trackListModel);
    trackList->setPosition(50,300);
    trackList->setSize(400,400);
    trackList->setSelected(0);
    mainMenuTop->add(trackList);

    practiceButton = new gcn::IconButton(
        "Gfx/GUI/PracticeButton.png",
        "Gfx/GUI/PracticeButtonHover.png",
        "Gfx/GUI/PracticeButtonPress.png"
        );
    globalScopeWidgets.push_back(practiceButton);
    practiceButton->setPosition(700, 30);
    practiceButton->addMouseListener(&mainMenuButtonListener);
    mainMenuTop->add(practiceButton);

    quickRaceButton = new gcn::IconButton(
        "Gfx/GUI/QuickRaceButton.png",
        "Gfx/GUI/QuickRaceButtonHover.png",
        "Gfx/GUI/QuickRaceButtonPress.png"
        );
    globalScopeWidgets.push_back(quickRaceButton);
    quickRaceButton->setPosition(700, 80);
    quickRaceButton->addMouseListener(&mainMenuButtonListener);
    mainMenuTop->add(quickRaceButton);

    singlePlayerButton = new gcn::IconButton(
        "Gfx/GUI/SinglePlayerButton.png",
        "Gfx/GUI/SinglePlayerButtonHover.png",
        "Gfx/GUI/SinglePlayerButtonPress.png"
        );
    globalScopeWidgets.push_back(singlePlayerButton);
    singlePlayerButton->setPosition(700, 130);
    singlePlayerButton->addMouseListener(&mainMenuButtonListener);
    mainMenuTop->add(singlePlayerButton);

    multiplayerButton = new gcn::IconButton(
        "Gfx/GUI/MultiplayerButton.png",
        "Gfx/GUI/MultiplayerButtonHover.png",
        "Gfx/GUI/MultiplayerButtonPress.png"
        );
    globalScopeWidgets.push_back(multiplayerButton);
    multiplayerButton->setPosition(700, 190);
    multiplayerButton->addMouseListener(&mainMenuButtonListener);
    mainMenuTop->add(multiplayerButton);


    replayButton = new gcn::IconButton(
        "Gfx/GUI/ReplayButton.png",
        "Gfx/GUI/ReplayButtonHover.png",
        "Gfx/GUI/ReplayButtonPress.png"
        );
    globalScopeWidgets.push_back(replayButton);
    replayButton->setPosition(700, 350);
    replayButton->addMouseListener(&mainMenuButtonListener);
    mainMenuTop->add(replayButton);

    optionsButton = new gcn::IconButton(
        "Gfx/GUI/OptionsButton.png",
        "Gfx/GUI/OptionsButtonHover.png",
        "Gfx/GUI/OptionsButtonPress.png"
        );
    globalScopeWidgets.push_back(optionsButton);
    optionsButton->setPosition(700, 420);
    optionsButton->addMouseListener(&mainMenuButtonListener);
    mainMenuTop->add(optionsButton);

    editorButton = new gcn::IconButton(
        "Gfx/GUI/EditorButton.png",
        "Gfx/GUI/EditorButtonHover.png",
        "Gfx/GUI/EditorButtonPress.png"
        );
    globalScopeWidgets.push_back(editorButton);
    editorButton->setPosition(700, 490);
    editorButton->addMouseListener(&mainMenuButtonListener);
    mainMenuTop->add(editorButton);

    quitButton = new gcn::IconButton(
        "Gfx/GUI/QuitButton.png",
        "Gfx/GUI/QuitButtonHover.png",
        "Gfx/GUI/QuitButtonPress.png"
        );
    globalScopeWidgets.push_back(quitButton);
    quitButton->setPosition(700, 650);
    quitButton->addMouseListener(&mainMenuButtonListener);
    mainMenuTop->add(quitButton);


    connectToField = new gcn::TextField("");
    globalScopeWidgets.push_back(connectToField);
    connectToField->setPosition(100,100);
    multiplayerMenuTop->add(connectToField);

    connectButton = new gcn::Button("Connect");
    globalScopeWidgets.push_back(connectButton);
    connectButton->setPosition(200,100);
    connectButton->addMouseListener(&lobbyButtonListener);
    multiplayerMenuTop->add(connectButton);

    hostButton = new gcn::Button("Host");
    globalScopeWidgets.push_back(hostButton);
    hostButton->setPosition(200,200);
    hostButton->addMouseListener(&lobbyButtonListener);
    multiplayerMenuTop->add(hostButton);

    startButton = new gcn::Button("Start");
    globalScopeWidgets.push_back(startButton);
    startButton->setPosition(200,300);
    startButton->addMouseListener(&lobbyButtonListener);
    multiplayerMenuTop->add(startButton);

    optionsTop = new gcn::Container();
    globalScopeWidgets.push_back(optionsTop);
    optionsTop->setDimension(gcn::Rectangle(100, 100, 500, 500));
    optionsTop->setVisible(false);
    //optionsTop->setOpaque(false);
    top->add(optionsTop);

    optionsArea = new gcn::TabbedArea();
    globalScopeWidgets.push_back(optionsArea);
    optionsArea->setDimension(gcn::Rectangle(0, 0, 500, 450));
    optionsTop->add(optionsArea);

    exitOptionsButton = new gcn::Button("Exit");
    globalScopeWidgets.push_back(exitOptionsButton);
    exitOptionsButton->setSize(100,40);
    exitOptionsButton->setPosition(250,460);
    exitOptionsButton->addMouseListener(&mainMenuButtonListener);
    optionsTop->add(exitOptionsButton);

    gameplayContainer = new gcn::Container();
    globalScopeWidgets.push_back(gameplayContainer);
    gameplayContainer->setDimension(gcn::Rectangle(50, 50, 400, 400));

    numBikesLabel = new gcn::Label("Number of Bikes");
    globalScopeWidgets.push_back(numBikesLabel);
    numBikesLabel->setPosition(10,10);
    gameplayContainer->add(numBikesLabel);

    numBikesSlider = new gcn::Slider(5,200);
    globalScopeWidgets.push_back(numBikesSlider);
    numBikesSlider->setStepLength(5);
    numBikesSlider->setPosition(210,10);
    numBikesSlider->setWidth(100);
    numBikesSlider->setHeight(20);
    numBikesSlider->setValue(options["NumBikes"].getValue<int>() );
    gameplayContainer->add(numBikesSlider);

    numBikesNumberLabel = new gcn::Label(JGTL::toString(options["NumBikes"].getValue<int>()));
    globalScopeWidgets.push_back(numBikesNumberLabel);
    numBikesNumberLabel->setPosition(310,10);
    numBikesNumberLabel->setWidth(50);
    gameplayContainer->add(numBikesNumberLabel);

    optionsArea->addTab("Gameplay",gameplayContainer);

    selectProfileTop = new gcn::Container();
    globalScopeWidgets.push_back(selectProfileTop);
    selectProfileTop->setDimension(gcn::Rectangle(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT));
    selectProfileTop->setOpaque(false);
    selectProfileTop->setVisible(false);
    top->add(selectProfileTop);

    profileList = new gcn::ListBox(&profileListModel);
    profileList->setPosition(50,300);
    profileList->setSize(400,200);
    profileList->setSelected(0);
    selectProfileTop->add(profileList);
    
    newProfileName = new gcn::TextField("");
    globalScopeWidgets.push_back(newProfileName);
    newProfileName->setPosition(100,400);
    newProfileName->setWidth(400);
    selectProfileTop->add(newProfileName);

    newProfileButton = new gcn::Button("Create Profile");
    globalScopeWidgets.push_back(newProfileButton);
    newProfileButton->setPosition(500,400);
    newProfileButton->addMouseListener(&mainMenuButtonListener);
    selectProfileTop->add(newProfileButton);

    chooseProfileButton = new gcn::Button("Select Profile");
    globalScopeWidgets.push_back(chooseProfileButton);
    chooseProfileButton->setPosition(500,300);
    chooseProfileButton->addMouseListener(&mainMenuButtonListener);
    selectProfileTop->add(chooseProfileButton);

    askPracticeTop = new gcn::Container();
    globalScopeWidgets.push_back(askPracticeTop);
    askPracticeTop->setDimension(gcn::Rectangle(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT));
    askPracticeTop->setOpaque(false);
    askPracticeTop->setVisible(false);
    top->add(askPracticeTop);

    askPracticeLabel = new gcn::Label();
    globalScopeWidgets.push_back(askPracticeLabel);
    askPracticeLabel->setPosition(200,100);
    askPracticeLabel->setSize(400,200);
    askPracticeLabel->setCaption("I see you are new here,\nwould you like to learn how to play?");
    askPracticeTop->add(askPracticeLabel);

    yesPracticeButton = new gcn::Button("Yes");
    globalScopeWidgets.push_back(yesPracticeButton);
    yesPracticeButton->setPosition(300,100);
    yesPracticeButton->addMouseListener(&mainMenuButtonListener);
    askPracticeTop->add(yesPracticeButton);

    noPracticeButton = new gcn::Button("No");
    globalScopeWidgets.push_back(noPracticeButton);
    noPracticeButton->setPosition(300,300);
    noPracticeButton->addMouseListener(&mainMenuButtonListener);
    askPracticeTop->add(noPracticeButton);

    firstPracticeMessageLabel = new gcn::Label();
    globalScopeWidgets.push_back(firstPracticeMessageLabel);
    firstPracticeMessageLabel->setPosition(100,50);
    firstPracticeMessageLabel->setSize(600,200);
    firstPracticeMessageLabel->setCaption("");
    firstPracticeMessageLabel->setVisible(false);
    top->add(firstPracticeMessageLabel);

    singlePlayerTop = new gcn::Container();
    globalScopeWidgets.push_back(singlePlayerTop);
    singlePlayerTop->setDimension(gcn::Rectangle(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT));
    singlePlayerTop->setOpaque(false);
    singlePlayerTop->setVisible(false);
    top->add(singlePlayerTop);

    cashLabel = new gcn::Label();
    globalScopeWidgets.push_back(cashLabel);
    cashLabel->setPosition(300,500);
    cashLabel->setSize(300,50);
    cashLabel->setCaption("Cash: ");
    singlePlayerTop->add(cashLabel);

    handlingUpgradeIcon = new gcn::IconButton(
        "Gfx/GUI/SinglePlayer/Handling0.png",
        "Gfx/GUI/SinglePlayer/Handling0.png",
        "Gfx/GUI/SinglePlayer/Handling0.png"
        );
    globalScopeWidgets.push_back(handlingUpgradeIcon);
    handlingUpgradeIcon->setPosition(50,550);
    handlingUpgradeIcon->setSize(128,128);
    singlePlayerTop->add(handlingUpgradeIcon);

    accelerationUpgradeIcon = new gcn::IconButton(
        "Gfx/GUI/SinglePlayer/Handling0.png",
        "Gfx/GUI/SinglePlayer/Handling0.png",
        "Gfx/GUI/SinglePlayer/Handling0.png"
        );
    globalScopeWidgets.push_back(accelerationUpgradeIcon);
    accelerationUpgradeIcon->setPosition(200,550);
    accelerationUpgradeIcon->setSize(128,128);
    singlePlayerTop->add(accelerationUpgradeIcon);

    topSpeedUpgradeIcon = new gcn::IconButton(
        "Gfx/GUI/SinglePlayer/Handling0.png",
        "Gfx/GUI/SinglePlayer/Handling0.png",
        "Gfx/GUI/SinglePlayer/Handling0.png"
        );
    globalScopeWidgets.push_back(topSpeedUpgradeIcon);
    topSpeedUpgradeIcon->setPosition(350,550);
    topSpeedUpgradeIcon->setSize(128,128);
    singlePlayerTop->add(topSpeedUpgradeIcon);

    tractionUpgradeIcon = new gcn::IconButton(
        "Gfx/GUI/SinglePlayer/Handling0.png",
        "Gfx/GUI/SinglePlayer/Handling0.png",
        "Gfx/GUI/SinglePlayer/Handling0.png"
        );
    globalScopeWidgets.push_back(tractionUpgradeIcon);
    tractionUpgradeIcon->setPosition(500,550);
    tractionUpgradeIcon->setSize(128,128);
    singlePlayerTop->add(tractionUpgradeIcon);

    turboUpgradeIcon = new gcn::IconButton(
        "Gfx/GUI/SinglePlayer/Handling0.png",
        "Gfx/GUI/SinglePlayer/Handling0.png",
        "Gfx/GUI/SinglePlayer/Handling0.png"
        );
    globalScopeWidgets.push_back(turboUpgradeIcon);
    turboUpgradeIcon->setPosition(650,550);
    turboUpgradeIcon->setSize(128,128);
    singlePlayerTop->add(turboUpgradeIcon);

    handlingCostLabel = new gcn::Label();
    globalScopeWidgets.push_back(handlingCostLabel);
    handlingCostLabel->setPosition(50,700);
    handlingCostLabel->setSize(128,50);
    singlePlayerTop->add(handlingCostLabel);

    accelerationCostLabel = new gcn::Label();
    globalScopeWidgets.push_back(accelerationCostLabel);
    accelerationCostLabel->setPosition(200,700);
    accelerationCostLabel->setSize(128,50);
    singlePlayerTop->add(accelerationCostLabel);

    topSpeedCostLabel = new gcn::Label();
    globalScopeWidgets.push_back(topSpeedCostLabel);
    topSpeedCostLabel->setPosition(350,700);
    topSpeedCostLabel->setSize(128,50);
    singlePlayerTop->add(topSpeedCostLabel);

    tractionCostLabel = new gcn::Label();
    globalScopeWidgets.push_back(tractionCostLabel);
    tractionCostLabel->setPosition(500,700);
    tractionCostLabel->setSize(128,50);
    singlePlayerTop->add(tractionCostLabel);

    turboCostLabel = new gcn::Label();
    globalScopeWidgets.push_back(turboCostLabel);
    turboCostLabel->setPosition(650,700);
    turboCostLabel->setSize(128,50);
    singlePlayerTop->add(turboCostLabel);

    chooseCircuitTop = new gcn::Container();
    globalScopeWidgets.push_back(chooseCircuitTop);
    chooseCircuitTop->setDimension(gcn::Rectangle(300, 200, SCREEN_WIDTH-600, SCREEN_HEIGHT-600));
    chooseCircuitTop->setOpaque(false);
    chooseCircuitTop->setVisible(false);
    singlePlayerTop->add(chooseCircuitTop);

    chooseCircuitLabel = new gcn::Label("Choose Circuit");
    globalScopeWidgets.push_back(chooseCircuitLabel);
    chooseCircuitLabel->setPosition(100,0);
    chooseCircuitTop->add(chooseCircuitLabel);

    circuitTop = new gcn::Container();
    globalScopeWidgets.push_back(circuitTop);
    circuitTop->setDimension(gcn::Rectangle(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT));
    circuitTop->setOpaque(false);
    circuitTop->setVisible(false);
    singlePlayerTop->add(circuitTop);

    standingsHeaderLabel = new gcn::Label();
    globalScopeWidgets.push_back(standingsHeaderLabel);
    standingsHeaderLabel->setPosition(200,100);
    standingsHeaderLabel->setSize(300,300);
    standingsHeaderLabel->setCaption("STANDINGS");
    circuitTop->add(standingsHeaderLabel);

    standingsLabel = new gcn::Label();
    globalScopeWidgets.push_back(standingsLabel);
    standingsLabel->setPosition(200,100);
    standingsLabel->setSize(250,310);
    standingsLabel->setCaption("STANDINGS");
    circuitTop->add(standingsLabel);

    playNextMatch = new gcn::Button("Play Next Match");
    globalScopeWidgets.push_back(playNextMatch);
    playNextMatch->setPosition(800,200);
    playNextMatch->addMouseListener(&singlePlayerButtonListener);
    circuitTop->add(playNextMatch);

    forfeitCircuit = new gcn::Button("Forfeit Circuit");
    globalScopeWidgets.push_back(forfeitCircuit);
    forfeitCircuit->setPosition(800,300);
    forfeitCircuit->addMouseListener(&singlePlayerButtonListener);
    circuitTop->add(forfeitCircuit);

    returnToMainMenu = new gcn::Button("Return to Main Menu");
    globalScopeWidgets.push_back(returnToMainMenu);
    returnToMainMenu->setPosition(800,400);
    returnToMainMenu->addMouseListener(&singlePlayerButtonListener);
    singlePlayerTop->add(returnToMainMenu);

    exitToDesktop = new gcn::Button("Exit to Desktop");
    globalScopeWidgets.push_back(exitToDesktop);
    exitToDesktop->setPosition(800,500);
    exitToDesktop->addMouseListener(&singlePlayerButtonListener);
    singlePlayerTop->add(exitToDesktop);

    {
        //Initialize images
        worldMapImage = new sf::Image();
        worldMapImage->LoadFromFile("Gfx/GUI/background_worldmap_menu.png");
    }

    {
        //Initialize obstacles
        ifstream infile("Gfx/Obstacles/Obstacles.physics");

        while(true)
        {
            shared_ptr<ObstacleDefinition> od(new ObstacleDefinition());
            infile >> od->name;
            cout << "Loading obstacle: " << od->name << endl;
            if(od->name == string("__FINISHED__"))
            {
                break;
            }
            int imageCount;
            infile >> imageCount;
            for(int a=0;a<imageCount;a++)
            {
                string imagename;
                int zpos;
                infile >> imagename >> zpos;
                pair<sf::Image,int> imageZPair;
                imageZPair.first.LoadFromFile(imagename);
                imageZPair.second = zpos;
                od->imageZPairs.push_back(imageZPair);
            }
            infile >> od->spriteCenter.x >> od->spriteCenter.y;
            infile >> od->zWidth;
            while(true)
            {
                int numVertices;
                infile >> numVertices;
                if(!numVertices)
                {
                    if(od->shapes.size()==0)
                    {
                        od->xRange = JGTL::Range<int>(0,od->imageZPairs[0].first.GetWidth());
                    }
                    break;
                }
                b2Vec2 vertices[4096];
                int xmin = 1e6;
                int xmax = -1e6;
                for(int a=0;a<numVertices;a++)
                {
                    infile >> vertices[a].x >> vertices[a].y;
                    vertices[a].x -= od->spriteCenter.x;
                    vertices[a].y -= od->spriteCenter.y;
                    xmin = min(xmin,int(vertices[a].x));
                    xmax = max(xmax,int(vertices[a].x));
                    vertices[a].x *= WORLD_PHYSICS_RATIO;
                    vertices[a].y *= WORLD_PHYSICS_RATIO;
                }
                od->xRange = JGTL::Range<int>(min(xmin,od->xRange.low),max(xmax,od->xRange.high));
                shared_ptr<b2PolygonShape> newShape(new b2PolygonShape());
                newShape->Set(vertices,numVertices);
                od->shapes.push_back(newShape);
            }

            obstacleDefinitionMap[od->name] = od;
        }
    }

    {
        //Initialize circuits
        ifstream infile("data/Circuits.dat");

        while(true)
        {
            shared_ptr<Circuit> circuit(new Circuit());
            while(true)
            {
                string circuitWord;
                infile >> circuitWord;
                if(circuitWord==string("__ALL_DONE__"))
                {
                    break;
                }
                if(circuitWord==string("__NAME_DONE__"))
                {
                    break;
                }
                if(circuit->name.length())
                {
                    circuit->name.append(string(" "));
                }
                circuit->name.append(circuitWord);
            }
            if(circuit->name.length()==0)
            {
                break;
            }
            while(true)
            {
                string trackName;
                infile >> trackName;
                if(trackName==string("__CIRCUIT_DONE__"))
                {
                    break;
                }
                circuit->trackNames.push_back(trackName);
            }
            circuitMap[circuit->name] = circuit;
        }
    }

    return true;
}

void handleEvents()
{
    sf::Event newEvent;
    while (app->GetEvent(newEvent))
    {
        ignoreMouseInput = false;
        if(io_service==NULL || connectionSucceeded==true)
        {
            //Disable GUI input while connecting
            input->pushEvent(newEvent, app->GetInput());
            gui->logic();
        }
        switch(newEvent.Type)
        {
        case sf::Event::Closed:
            quit=true;
            break;
        case sf::Event::JoyMoved:
            {
                if(fabsf(newEvent.JoyMove.Position)<=25)
                {
                    {
                        pair<unsigned int, pair<unsigned int,bool> > idAxisDirectionPair
                            (
                            newEvent.JoyMove.JoystickId,
                            pair<unsigned int,bool>(newEvent.JoyMove.Axis,true)
                            );

                        if(axisDown.find( idAxisDirectionPair )!=axisDown.end())
                        {
                            axisDown.erase(idAxisDirectionPair);
                            if(axisInputMap.find(idAxisDirectionPair)!=axisInputMap.end())
                            {
                                if(world)
                                {
                                    world->inputStop(axisInputMap[idAxisDirectionPair]);
                                }
                            }
                        }
                    }

                    {
                        pair<unsigned int, pair<unsigned int,bool> > idAxisDirectionPair
                            (
                            newEvent.JoyMove.JoystickId,
                            pair<unsigned int,bool>(newEvent.JoyMove.Axis,false)
                            );

                        if(axisDown.find( idAxisDirectionPair )!=axisDown.end())
                        {
                            axisDown.erase(idAxisDirectionPair);
                            if(axisInputMap.find(idAxisDirectionPair)!=axisInputMap.end())
                            {
                                if(world)
                                {
                                    world->inputStop(axisInputMap[idAxisDirectionPair]);
                                }
                            }
                        }
                    }
                }
                else
                {

                    pair<unsigned int, pair<unsigned int,bool> > idAxisDirectionPair
                        (
                        newEvent.JoyMove.JoystickId,
                        pair<unsigned int,bool>(newEvent.JoyMove.Axis,newEvent.JoyMove.Position>0)
                        );

                    if(axisDown.find( idAxisDirectionPair )==axisDown.end())
                    {
                        axisDown.insert(idAxisDirectionPair);
                        if(axisInputMap.find(idAxisDirectionPair)!=axisInputMap.end())
                        {
                            if(world)
                            {
                                world->inputStart(axisInputMap[idAxisDirectionPair]);
                            }
                        }
                    }
                }
            }
            break;
        case sf::Event::JoyButtonPressed:
            {
                pair<unsigned int,unsigned int> idButtonPair(newEvent.JoyButton.JoystickId,newEvent.JoyButton.Button);
                if(buttonsDown.find( idButtonPair )==buttonsDown.end())
                {
                    buttonsDown.insert(idButtonPair);
                    if(buttonInputMap.find(idButtonPair)!=buttonInputMap.end())
                    {
                        if(world)
                        {
                            world->inputStart(buttonInputMap[idButtonPair]);
                        }
                    }
                }
            }
            break;
        case sf::Event::JoyButtonReleased:
            {
                pair<unsigned int,unsigned int> idButtonPair(newEvent.JoyButton.JoystickId,newEvent.JoyButton.Button);
                if(buttonsDown.find( idButtonPair )!=buttonsDown.end())
                {
                    buttonsDown.erase(idButtonPair);
                    if(buttonInputMap.find(idButtonPair)!=buttonInputMap.end())
                    {
                        if(world)
                        {
                            world->inputStop(buttonInputMap[idButtonPair]);
                        }
                    }
                }
            }
            break;
        case sf::Event::KeyPressed:
            if(keysDown.find(newEvent.Key.Code)==keysDown.end())
            {
                keysDown.insert(newEvent.Key.Code);
                if(keyInputMap.find(newEvent.Key.Code)!=keyInputMap.end())
                {
                    if(world)
                        world->inputStart(keyInputMap[newEvent.Key.Code]);
                }
            }
            if(newEvent.Key.Code==sf::Key::Escape)
            {
                nextGameMode = GAME_MODE_MAIN_MENU;
            }
            if(newEvent.Key.Code==sf::Key::Y)
            {
                if(world) world->displayPhysics = !world->displayPhysics;
            }
            if(newEvent.Key.Code==sf::Key::F11)
            {
                sf::Image dumpImage;
                dumpImage.Create(app->GetWidth(),app->GetHeight());
                dumpImage.CopyScreen(*app);
                dumpImage.SaveToFile("Screenshot.png");
            }
            break;
        case sf::Event::KeyReleased:
            if(keysDown.find(newEvent.Key.Code)!=keysDown.end())
            {
                keysDown.erase(keysDown.find(newEvent.Key.Code));
                if(keyInputMap.find(newEvent.Key.Code)!=keyInputMap.end())
                {
                    if(world)
                        world->inputStop(keyInputMap[newEvent.Key.Code]);
                }
            }
            break;
        case sf::Event::LostFocus:
            //Release any keys that are down
            for(set<sf::Key::Code>::iterator it = keysDown.begin();
                it != keysDown.end();
                it++)
            {
                if(keyInputMap.find(*it)!=keyInputMap.end())
                {
                    if(world)
                        world->inputStop(keyInputMap[*it]);
                }
            }
            keysDown.clear();
            break;
        case sf::Event::GainedFocus:
            //Press any keys that are down
            for(map<sf::Key::Code,InputType>::iterator it = keyInputMap.begin();
                it != keyInputMap.end();
                it++)
            {
                if(app->GetInput().IsKeyDown(it->first))
                {
                    if(world)
                        world->inputStop(it->second);
                }
            }
            break;
        case sf::Event::MouseButtonPressed:
            if(world && !ignoreMouseInput)
                world->onMouseDown(newEvent);
            break;
        case sf::Event::MouseButtonReleased:
            if(world && !ignoreMouseInput)
                world->onMouseUp(newEvent);

            if(chooseCircuitTop->isVisible())
            {
                if(
                    newEvent.MouseButton.X>=200 && 
                    newEvent.MouseButton.X<=700 && 
                    newEvent.MouseButton.Y>=300 && 
                    newEvent.MouseButton.Y<=600
                    )
                {
                    //Load circuit
                    currentProfile->currentCircuit = circuitMap.begin()->second;
                    currentProfile->circuitTrackIndex=0;
                    currentProfile->playerPoints.clear();
                    currentProfile->playerPoints.push_back( pair<string,int>(currentProfile->playerName,0) );
                    for(int a=1;a<10;a++)
                    {
                        string computerName = getRandomName(RNG->getDouble());
                        for(int b=0;b<currentProfile->playerPoints.size();b++)
                        {
                            if(currentProfile->playerPoints[b].first==computerName)
                            {
                                computerName = getRandomName(RNG->getDouble());
                                b = -1;
                            }
                        }
                        currentProfile->playerPoints.push_back( pair<string,int>(computerName,0) );
                    }
                }
            }

            break;
        case sf::Event::MouseMoved:
            break;
        default:
            cout << "GOT EVENT OF TYPE: " << newEvent.Type << endl;
        }
    }
}

void run()
{
    //initialize track files
    trackFiles.clear();
    boost::filesystem::path trackFilePath("./Tracks");
    if ( boost::filesystem::is_directory( trackFilePath ) )
    {
        //std::cout << "\nIn directory: "
        //<< profilePath.native_directory_string() << "\n\n";
        boost::filesystem::directory_iterator end_iter;
        for ( boost::filesystem::directory_iterator dir_itr( trackFilePath );
            dir_itr != end_iter;
            ++dir_itr )
        {
            if ( boost::filesystem::is_directory( dir_itr->status() ) )
            {
            }
            else if ( boost::filesystem::is_regular_file( dir_itr->status() ) )
            {
                string filename = dir_itr->path().filename().string();

                if(boost::ifind_first(filename,"__BACKUP__"))
                {
                    continue;
                }

                if(boost::ifind_first(filename,"__EMPTY__"))
                {
                    continue;
                }

                if(boost::iends_with(filename,".trk"))
                {
                    trackFiles.push_back(filename.substr(0,filename.length()-4));
                }
            }
            else
            {
            }
        }
    }
    else
    {
        throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
    }

    while(app->IsOpened() && quit==false && gameMode == nextGameMode)
    {
#ifdef WIN32
        assert( (_controlfp(0, 0) & _MCW_PC) == _PC_24 );
        assert( (_controlfp(0, 0) & _MCW_RC) == _RC_NEAR );
#endif

        {
            //Initialize profile files
            profileFiles.clear();
            bool setSelection = profileFiles.empty();
            int selected = -1;
            if(setSelection) selected = profileList->getSelected();
            boost::filesystem::path profileFilePath("./Profiles");
            if ( boost::filesystem::is_directory( profileFilePath ) )
            {
                //std::cout << "\nIn directory: "
                //<< profilePath.native_directory_string() << "\n\n";
                boost::filesystem::directory_iterator end_iter;
                for ( boost::filesystem::directory_iterator dir_itr( profileFilePath );
                    dir_itr != end_iter;
                    ++dir_itr )
                {
                    if ( boost::filesystem::is_directory( dir_itr->status() ) )
                    {
                    }
                    else if ( boost::filesystem::is_regular_file( dir_itr->status() ) )
                    {
                        string filename = dir_itr->path().filename().string();

                        if(boost::ifind_first(filename,"__EMPTY__"))
                        {
                            continue;
                        }

                        if(boost::iends_with(filename,".pfl"))
                        {
                            profileFiles.push_back(filename.substr(0,filename.length()-4));
                        }
                    }
                    else
                    {
                    }
                }
            }
            else
            {
                throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
            }
            if(setSelection)
            {
                profileList->setSelected(0);
            }
        }

        app->Clear();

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

        gui->logic();

        glEnable(GL_TEXTURE_2D);
        glDisable(GL_DEPTH_TEST);
        gui->draw();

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

        if(currentProfile)
        {
            if(currentProfile->currentCircuit)
            {
                if(currentProfile->circuitTrackIndex>=currentProfile->currentCircuit->trackNames.size())
                {
                    //Circuit has finished
                    circuitTop->setVisible(true);
                    chooseCircuitTop->setVisible(false);
                    forfeitCircuit->setCaption("Finish circuit");
                    forfeitCircuit->setVisible(true);
                    playNextMatch->setVisible(false);
                }
                else
                {
                    circuitTop->setVisible(true);
                    chooseCircuitTop->setVisible(false);
                    forfeitCircuit->setCaption("Forfeit circuit");
                    forfeitCircuit->setVisible(true);
                    playNextMatch->setVisible(true);
                }
                //Update standings
                string standingsString;
                for(int a=0;a<currentProfile->playerPoints.size();a++)
                {
                    standingsString += 
                        currentProfile->playerPoints[a].first + 
                        string(" ") + 
                        JGTL::toString(currentProfile->playerPoints[a].second) + 
                        string("\n");
                }
                standingsLabel->setCaption(standingsString);
            }
            else
            {
                if(askPracticeTop->isVisible())
                {
                }
                else
                {
                    chooseCircuitTop->setVisible(true);
                    circuitTop->setVisible(false);
                    forfeitCircuit->setVisible(false);
                    playNextMatch->setVisible(false);

                    worldMapImage->Bind();
                    glBegin(GL_QUADS);
                    glColor4f(1.0,1.0,1.0,1.0);
                    glTexCoord2f(0, 0);
                    glVertex3f(200,300,0);
                    glTexCoord2f(1, 0);
                    glVertex3f(700,300,0);
                    glTexCoord2f(1, 1);
                    glVertex3f(700,600,0);
                    glTexCoord2f(0, 1);
                    glVertex3f(200,600,0);
                    glEnd();
                }
            }

            if(currentProfile->handling>=3)
            {
                handlingCostLabel->setCaption("MAXED OUT");
            }
            else
            {
                handlingCostLabel->setCaption( JGTL::toString(1000*(currentProfile->handling+1)*(currentProfile->handling+1)) );
            }

            if(currentProfile->acceleration>=3)
            {
                accelerationCostLabel->setCaption("MAXED OUT");
            }
            else
            {
                accelerationCostLabel->setCaption( JGTL::toString(1000*(currentProfile->acceleration+1)*(currentProfile->acceleration+1)) );
            }
        }


        //Update options
        options["NumBikes"].setValue<int>( (int(numBikesSlider->getValue())/5)*5 );
        numBikesNumberLabel->setCaption(JGTL::toString(options["NumBikes"].getValue<int>()));
        if(oldOptions != options)
        {
            cout << "OPTIONS CHANGED\n";
            oldOptions = options;
            ofstream outfile("data/Options.dat");
            for(map<string,OptionType >::iterator it=options.begin();
                it != options.end();
                it++)
            {
                switch(it->second.getTypeOfData())
                {
                case 1:
                    outfile << it->first << " string " << it->second.getValue<string>() << endl;
                    break;
                case 2:
                    outfile << it->first << " double " << it->second.getValue<double>() << endl;
                    break;
                case 3:
                    outfile << it->first << " int " << it->second.getValue<int>() << endl;
                    break;
                }
            }
        }

        time_t curtime = time(NULL);

        if(io_service)
        {
            io_service->poll();
        }

        if(
            (io_service && connectionSucceeded==false) && 
            (curtime>connectTime+20 || connectionFailed)
            )
        {
            //Took too long or failed
            cout << "CONNECTION RESET\n";
            if(mySocket)
            {
                mySocket->close();
                delete mySocket;
                mySocket = NULL;
            }
            if(portCheckSocket)
            {
                portCheckSocket->close();
                delete portCheckSocket;
                portCheckSocket = NULL;
            }
            if(io_service)
            {
                io_service->stop();
                delete io_service;
                io_service = NULL;

                pleaseWaitLabel->setVisible(false);
            }
        }
        else if(connectionSucceeded && portCheckSocket)
        {
            cout << "CONNECTION SUCCEEDED\n";
            if(portCheckSocket)
            {
                portCheckSocket->close();
                delete portCheckSocket;
                portCheckSocket = NULL;
            }

            pleaseWaitLabel->setVisible(false);

            mainMenuTop->setVisible(false);
            multiplayerMenuTop->setVisible(true);
        }

        if(rakPeer)
        {
            pollConnectionManager();
        }

        handleEvents();

        //app->Display();
        postProcessing->run();
    }
}

void halt()
{
    delete worldMapImage;

    currentProfile.reset();

    gui->setTop(NULL);
    for(int a=int(globalScopeWidgets.size())-1;a>=0;a--)
    {
        delete globalScopeWidgets[a];
    }
    delete font;
    delete gui;

    if(rakPeer)
    {
        deinitConnectionManager();
    }

    delete input;
    delete graphics;
    delete imageLoader;

	SPK::SPKFactory::getInstance().traceAll();
	SPK::SPKFactory::getInstance().destroyAll();
    SPK::SPKFactory::getInstance().traceAll();

    SPK::SPKFactory::destroyInstance();

    for(int a=0;a<particleImages.size();a++)
    {
        delete particleImages[a];
    }

    delete app;

    soundLoopMap.clear();
    soundBufferMap.clear();
}

int main(int argc, char **argv)
{
#ifdef WIN32
    //Guarantee reproducability of floating point
    _controlfp(_PC_24, _MCW_PC);
    _controlfp(_RC_NEAR, _MCW_RC) ;
#endif

#ifdef _MSC_VER
    //VERY TIME CONSUMING
    //_CrtSetDbgFlag ( _CRTDBG_CHECK_ALWAYS_DF | _CRTDBG_ALLOC_MEM_DF | _CRTDBG_LEAK_CHECK_DF ); 

    _CrtSetDbgFlag ( _CRTDBG_ALLOC_MEM_DF | _CRTDBG_LEAK_CHECK_DF ); 

    //_CrtSetBreakAlloc(282205);
#endif

    //try
    {
        if(!init())
        {
            return 1;
        }
        if (getenv("HYPERBIKE_MUTE"))
        {
            sf::Listener::SetGlobalVolume(0.0f);
        }
        if (getenv("HYPERBIKE_COMPARISON_DRIVE"))
        {
            nextGameMode = GAME_MODE_SINGLEPLAYER;
            gameInput.numHumanPlayers = 1;
            gameInput.gameMode = nextGameMode;
            gameInput.currentTrack = "PracticeTrack";
            gameInput.playerCount = options["NumBikes"].getValue<int>();
            for (int i = 0; i < gameInput.playerCount; ++i)
                strcpy(gameInput.playerNames[i], getRandomName(RNG->getDouble()).c_str());
            gameInput.playerBikeIndex = gameInput.playerCount / 2;
            strcpy(gameInput.playerNames[gameInput.playerBikeIndex], "PLAYER");
            gameInput.humanPlayers[0] = gameInput.playerBikeIndex;
            gameInput.latency = 5;
            gameInput.numLaps = 3;
        }
        while(!quit && nextGameMode != GAME_MODE_QUIT)
        {
            gameMode = nextGameMode;
            switch(gameMode)
            {
            case GAME_MODE_MAIN_MENU:
                backgroundIcon->setVisible(true);
                if(currentProfile)
                {
                    singlePlayerTop->setVisible(true);
                }
                else
                {
                    mainMenuTop->setVisible(true);
                }
                run();
                break;
            default:
                mainMenuTop->setVisible(false);
                multiplayerMenuTop->setVisible(false);
                singlePlayerTop->setVisible(false);
                backgroundIcon->setVisible(false);
                runGame();
                firstPracticeStage=0;
                firstPracticeMessageLabel->setVisible(false);
                break;
            }
        }
        halt();
    }
    /*
    catch (gcn::Exception e)
    {
        std::cout << e.getMessage() << std::endl;
    }
    catch (std::exception e)
    {
        std::cout << "Std exception: " << e.what() << std::endl;
    }
    catch (...)
    {
        std::cout << "Unknown exception" << std::endl;
    }
    */

    return 1;
}

vector<gcn::Widget*> inGameWidgets;

class EditorButtonListener : public gcn::MouseListener
{
    void mouseReleased(gcn::MouseEvent& mouseEvent)
    {
        gcn::Button *buttonSource = (gcn::Button*)mouseEvent.getSource();
        if(buttonSource->getCaption().length()==1)
        {
            //world->addDesign(world->cameraPosition.potentialValue+JGTL::Vector2<int>(SCREEN_WIDTH/2,0),(DesignType)(buttonSource->getCaption()[0]-'A'),0);
        }

        if(buttonSource->getCaption()==string("Save"))
        {
            world->saveTrack(string("Tracks/")+loadSaveTextField->getText()+string(".trk"));
        }
        else if(buttonSource->getCaption()==string("Load"))
        {
            world->loadTrack(string("Tracks/")+loadSaveTextField->getText()+string(".trk"));
        }
        else if(buttonSource->getCaption()==string("DELETE OBSTACLE"))
        {
            world->obstacleBrush = "";
        }
        else
        {
            //It must be an obstacle
            world->obstacleBrush = buttonSource->getCaption();
        }
        ignoreMouseInput=true;
    }
};
EditorButtonListener editorButtonListener;

int runGame()
{

    gcn::Button* button;

    switch(gameMode)
    {
    case GAME_MODE_EDITOR:
        loadSaveTextField = new gcn::TextField("MyTrack");
        inGameWidgets.push_back(loadSaveTextField);
        loadSaveTextField->setPosition(10,10);
        loadSaveTextField->setWidth(180);
        top->add(loadSaveTextField);

        button = new gcn::Button( "Save" );
        inGameWidgets.push_back(button);
        button->setPosition(200, 10);
        button->addMouseListener(&editorButtonListener);
        top->add(button);

        button = new gcn::Button( "Load" );
        inGameWidgets.push_back(button);
        button->setPosition(250, 10);
        button->addMouseListener(&editorButtonListener);
        top->add(button);

        button = new gcn::Button( "DELETE OBSTACLE" );
        inGameWidgets.push_back(button);
        button->setPosition(20, 50);
        button->addMouseListener(&editorButtonListener);
        top->add(button);

        
        int a=0;
        for(
            map<string,shared_ptr<ObstacleDefinition> >::iterator it = obstacleDefinitionMap.begin();
            it != obstacleDefinitionMap.end();
            a++,it++
                )
        {
            button = new gcn::Button( it->first );
            inGameWidgets.push_back(button);
            button->setPosition(20 + 100*(a/10), 100 + 40*(a%10));
            button->addMouseListener(&editorButtonListener);
            top->add(button);
        }

        break;
    }

    gameInput.landscape = options["Landscape"].getValueRef<string>();
	world = new World(gameInput);
    world->initialize(gameInput);
    if(gameMode != GAME_MODE_EDITOR)
    {
        if(gameInput.currentTrack.length())
        {
            world->loadTrack(string("Tracks/")+gameInput.currentTrack+string(".trk"));
            gameInput.currentTrack = "";
        }
        else if(trackList->getSelected()!=0)
        {
            world->loadTrack(string("Tracks/")+trackFiles[trackList->getSelected()-1]+string(".trk"));
        }
        else
        {
            //Default track is already loaded
            //world->loadDefaultTrack();
        }
    }

    // Optional repeatable input trace for cross-engine capture and measurement.
    // Normal play is unchanged unless this environment variable is set.
    const bool comparisonDrive = getenv("HYPERBIKE_COMPARISON_DRIVE") != NULL;
    bool comparisonLaneChanged = false;
    int comparisonLaneTick = -1;
    bool comparisonStarted = false;
    const char* comparisonBailText = getenv("HYPERBIKE_COMPARE_BAIL_TICK");
    const int comparisonBailTick = comparisonBailText ? atoi(comparisonBailText) : -1;
    bool comparisonBailed = false;

    boost::xtime nextUpdateTime;
    boost::xtime_get(&nextUpdateTime, boost::TIME_UTC_);

    boost::xtime curTime;

    boost::xtime_get(&curTime, boost::TIME_UTC_);
    int frames=0;
    boost::xtime::xtime_sec_t sec = curTime.sec;

    boost::xtime lastDrawTime;
    boost::xtime curDrawTime;
    boost::xtime_get(&lastDrawTime, boost::TIME_UTC_);
    boost::xtime_get(&curDrawTime, boost::TIME_UTC_);

    while(app->IsOpened() && quit==false && gameMode == nextGameMode)
    {
#ifdef WIN32
        assert( (_controlfp(0, 0) & _MCW_PC) == _PC_24 );
        assert( (_controlfp(0, 0) & _MCW_RC) == _RC_NEAR );
#endif

	    boost::xtime_get(&curTime, boost::TIME_UTC_);

        if(sec != curTime.sec)
        {
            cout << "FPS: " << frames << endl;
            frames=0;
            sec=curTime.sec;
        }

        frames++;

        if(rakPeer)
        {
            pollConnectionManager();
        }

        handleEvents();

        if (comparisonDrive && gameMode == GAME_MODE_SINGLEPLAYER && !comparisonStarted && world->tick >= 300)
        {
            world->inputStart(INPUT_INCREASE_GEAR);
            comparisonStarted = true;
        }
        if (comparisonDrive && gameMode == GAME_MODE_SINGLEPLAYER && comparisonBailTick >= 0 &&
            !comparisonBailed && world->tick >= comparisonBailTick)
        {
            world->inputStart(INPUT_BAIL);
            comparisonBailed = true;
            cout << "COMPARISON_BAIL " << world->tick << endl;
        }
        if (comparisonDrive && gameMode == GAME_MODE_SINGLEPLAYER && !comparisonLaneChanged &&
            world->tanks[gameInput.playerBikeIndex]->position.x > 10500)
        {
            world->inputStart(INPUT_CHANGE_LANE_DOWN);
            comparisonLaneTick = world->tick;
            comparisonLaneChanged = true;
        }
        if (comparisonLaneTick >= 0 && world->tick >= comparisonLaneTick + 15)
        {
            world->inputStop(INPUT_CHANGE_LANE_DOWN);
            comparisonLaneTick = -1;
        }

        switch(firstPracticeStage)
        {
        case 1:
            if(world->tanks[0]->segments[SEGMENT_BODY].rigidBody->GetLinearVelocity().x>2)
            {
                firstPracticeStage=2;
                firstPracticeMessageLabel->setCaption("Great! Now hold the Brake/Reverse key\nto reverse. (Default 'Z')");
            }
            break;
        case 2:
            if(world->tanks[0]->segments[SEGMENT_BODY].rigidBody->GetLinearVelocity().x<-2)
            {
                firstPracticeStage=3;
                firstPracticeMessageLabel->setCaption("Awesome job! Pop a wheelie by activating your CCR Jets.\n(Default 'left arrow')");
            }
            break;
        case 3:
            if(
                world->tanks[0]->segments[SEGMENT_BODY].rigidBody->GetAngle()<-M_PI_4/2 &&
                world->tanks[0]->segments[SEGMENT_BODY].rigidBody->GetAngularVelocity()<2
                )
            {
                firstPracticeStage=4;
                firstPracticeMessageLabel->setCaption("Fantastic!!! Pull a stoppie by activating your CR Jets.\n(Default 'right arrow')");
            }
            break;
        case 4:
            if(
                world->tanks[0]->segments[SEGMENT_BODY].rigidBody->GetAngle()>M_PI_4/2 &&
                world->tanks[0]->segments[SEGMENT_BODY].rigidBody->GetAngularVelocity()>2
                )
            {
                firstPracticeStage=5;
                firstPracticeMessageLabel->setCaption("You are a quick learner!!!!  Now Try to jump over the\nnext couple of hills.\nUse your jets to Land directly on both wheels for a\nspeed boost.");
            }
            break;
        case 5:
            if(
                world->tanks[0]->position.x>10000
                )
            {
                firstPracticeStage=6;
                firstPracticeMessageLabel->setCaption("There is a boulder up ahead, move around it by changing lanes.\n(Default: 'up arrow' and 'down arrow')");
            }
            break;
        case 6:
            if(
                world->tanks[0]->position.z>100
                )
            {
                firstPracticeStage=7;
                firstPracticeMessageLabel->setCaption("Great job! On the next hill you reach,\ntry to complete a backflip in mid-air by rotating 360-degrees. (Default: 'left arrow')");
            }
            break;
        case 7:
            if(world->tanks[0]->specialCounts[SPECIAL_BACKFLIP])
            {
                firstPracticeStage=8;
                firstPracticeMessageLabel->setCaption("Sick jump! Doing special moves like a\nbackflip will increase your turbo meter.\nNow try a front flip. (Default: 'right arrow')");
            }
            break;
        case 8:
            if(world->tanks[0]->specialCounts[SPECIAL_FRONTFLIP])
            {
                firstPracticeStage=9;
                firstPracticeMessageLabel->setCaption("Awesome!!! Now try to pull off a stunt. While in midair\nand level with the ground,\npress the stunt key. (Default 'S')");
            }
            break;
        case 9:
            if(world->tanks[0]->specialCounts[SPECIAL_STUNT])
            {
                firstPracticeStage=10;
                world->tanks[0]->boostMeter = BOOST_METER_NEEDED;
                firstPracticeMessageLabel->setCaption("Killer! I've filled your turbo meter, Activate your turbo to get\na sick speed boost!\n(Default 'space bar')");
            }
            break;
        case 10:
            if(world->tanks[0]->boostMeter<BOOST_METER_NEEDED/10)
            {
                firstPracticeStage=11;
                firstPracticeMessageLabel->setCaption("Wow! You were flying out there!!\nI've taught you everything I know, keep practicing or\npress 'escape' to start racing!");
            }
            break;
        default:
            break;
        }

        //cout << curTime.sec << '.' << curTime.nsec << " --- " 
            //<< nextUpdateTime.sec << '.' << nextUpdateTime.nsec << endl;
        for(int updatesPerDraw=0;updatesPerDraw<3 && xtime_cmp(nextUpdateTime,curTime)<=0;updatesPerDraw++)
        {
            int timeElapsed = 17;
            if(world->tick%3==0)
            {
                timeElapsed = 16;
            }
            if(world->update(timeElapsed))
            {
                if (comparisonDrive && gameMode == GAME_MODE_SINGLEPLAYER && world->tick % 60 == 0)
                {
                    const shared_ptr<TankVehicle>& bike = world->tanks[gameInput.playerBikeIndex];
                    cout << "COMPARISON " << world->tick << " " << bike->position.x << " "
                         << bike->position.y << " " << bike->position.z << " " << int(bike->lap)
                         << " " << bike->boostMeter << " " << bike->finishTime << endl;
                    if (getenv("HYPERBIKE_COMPARE_RIVALS"))
                    {
                        b2LineJoint* rear = static_cast<b2LineJoint*>(bike->getSegment(SEGMENT_BACK_WHEEL)->joint);
                        b2LineJoint* front = static_cast<b2LineJoint*>(bike->getSegment(SEGMENT_FRONT_WHEEL)->joint);
                        cout << "COMPARISON_SUSPENSION " << world->tick << " "
                             << rear->GetJointTranslation() * PHYSICS_WORLD_RATIO << " "
                             << front->GetJointTranslation() * PHYSICS_WORLD_RATIO << " "
                             << bike->getRagdollMode() << " " << bike->isBackTireOnGround() << " "
                             << bike->isFrontTireOnGround() << endl;
                        if (bike->getRagdollMode() & RAGDOLL_DRIVER)
                        {
                            for (int part = SEGMENT_HEAD; part < SEGMENT_BODY; ++part)
                            {
                                b2Body* limb = bike->getSegment(part)->rigidBody;
                                cout << "COMPARISON_PART " << world->tick << " " << part << " "
                                     << limb->GetPosition().x * PHYSICS_WORLD_RATIO << " "
                                     << limb->GetPosition().y * PHYSICS_WORLD_RATIO << " "
                                     << limb->GetAngle() << endl;
                            }
                        }
                        for (int i = 0; i < int(world->tanks.size()); ++i)
                        {
                            const shared_ptr<TankVehicle>& other = world->tanks[i];
                            const b2Body* body = other->segments[SEGMENT_BODY].rigidBody;
                            cout << "COMPARISON_RIDER " << world->tick << " " << i << " "
                                 << other->position.x << " " << other->position.y << " "
                                 << other->position.z << " " << int(other->lap) << " "
                                 << body->GetLinearVelocity().x << " " << body->GetLinearVelocity().y
                                 << " " << body->GetAngle() << endl;
                        }
                    }
                }
	            boost::xtime_get(&curTime, boost::TIME_UTC_);
                nextUpdateTime.nsec += NANOSECONDS_PER_SECOND/60;
                if(nextUpdateTime.nsec>NANOSECONDS_PER_SECOND)
                {
                    nextUpdateTime.nsec -= NANOSECONDS_PER_SECOND;
                    nextUpdateTime.sec++;
                }

                if(rakPeer)
                {
                    //Broadcast events
                    int futureIndex = world->tick-1+world->latency;
                    for(int a=0;a<world->eventBuffers.get(futureIndex)->size();a++)
                    {
                        char buf[4096];
                        buf[0] = ID_EVENT;
                        memcpy(
                            buf+1,
                            &(world->eventBuffers.get(futureIndex)->get(a).tick),
                            sizeof(int)
                            );
                        char charType = world->eventBuffers.get(futureIndex)->get(a).type;
                        memcpy(
                            buf+1+sizeof(int),
                            &charType,
                            sizeof(char)
                            );
                        memcpy(
                            buf+1+sizeof(int)+sizeof(char),
                            &(world->eventBuffers.get(futureIndex)->get(a).bikeIndex),
                            sizeof(int)
                            );
                        rakPeer->Send(
                            buf,1+sizeof(int)+sizeof(char)+sizeof(int),
                            HIGH_PRIORITY,RELIABLE_ORDERED,0,RakNet::UNASSIGNED_SYSTEM_ADDRESS,true
                            );
                    }
                }

                if(world->timeSincePlayerFinish>5000)
                {
                    if (comparisonDrive) cout << "COMPARISON_ENDED " << world->tick << endl;
                    nextGameMode = GAME_MODE_MAIN_MENU;

                    if(currentProfile)
                    {
                        std::vector<shared_ptr<TankVehicle> > bikes = world->tanks;

                        for(int a=0;a<bikes.size();a++)
                        {
                            if(bikes[a]->finishTime==0)
                            {
                                //Give current time as finish time
                                bikes[a]->finishTime = world->tick;
                            }
                        }

                        for(int a=0;a<bikes.size();a++)
                        {
                            for(int b=0;b<int(bikes.size())-1;b++)
                            {
                                if(bikes[b]->finishTime>bikes[b+1]->finishTime)
                                {
                                    swap(bikes[b],bikes[a]);
                                }
                            }
                        }

                        currentProfile->circuitTrackIndex++;
                        /* Points are awarded based on regression from this data:
                        0,185,1,170,2,165,3,160,4,155,5,150,6,146,7,142,8,138,9,134,10,130,11,127,12,124,13,121,14,118,15,115,16,112,17,109,18,106,19,103,20,100,21,97,22,94,23,91,24,88,25,85,26,82,27,79,28,76,29,73,30,70,31,67,32,64,33,61,34,58,35,55,36,52,37,49,38,46,39,43,40,40,41,37,42,34
                        */
                        for(int a=0;a<bikes.size();a++)
                        {
                            for(int b=0;b<currentProfile->playerPoints.size();b++)
                            {
                                if(currentProfile->playerPoints[b].first!=bikes[a]->name)
                                    continue;

                                if(a==0)
                                {
                                    currentProfile->playerPoints[b].second += 185;
                                }
                                else if(a<10)
                                {
                                    currentProfile->playerPoints[b].second += int(175.595 + 0.108225*a*a - 5.558225*a);
                                }
                                else
                                {
                                    currentProfile->playerPoints[b].second += 160 - 3*a;
                                }
                            }
                        }

                        currentProfile->save();
                    }
                }
            }
            else
            {
                //We are blocked by something, break
                break;
            }
        }

        boost::xtime_get(&curDrawTime, boost::TIME_UTC_);
        int drawTimeElapsed = subtractMS(curDrawTime,lastDrawTime);
        if(drawTimeElapsed<0)
        {
            throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
        }
        if(drawTimeElapsed)
        {
            app->Clear();
            boost::xtime_get(&lastDrawTime, boost::TIME_UTC_);
            world->draw(drawTimeElapsed);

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

            gui->logic();

            glEnable(GL_TEXTURE_2D);
            glDisable(GL_DEPTH_TEST);
            gui->draw();

            //app->Display();
            postProcessing->run();
        }

    }

    while(inGameWidgets.empty()==false)
    {
        delete inGameWidgets.back();
        inGameWidgets.pop_back();
    }

    delete world;
    world = NULL;

	return 0;
}

int main_unused2()
{
    // Check that the system can use post effects
    if (sf::Shader::IsAvailable() == false)
        return EXIT_SUCCESS;

    // Create the main window
    sf::RenderWindow App(sf::VideoMode(800, 600), "SFML PostFX");

    sf::RenderImage renderImage;
    renderImage.Create(App.GetWidth(), App.GetHeight()); 

    // Load a cute background image to display :)
    sf::Image BackgroundImage;
    if (!BackgroundImage.LoadFromFile("background.jpg"))
        return EXIT_FAILURE;
    sf::Sprite Background(BackgroundImage);

    // Load the effect
    sf::Shader Effect;
    if (!Effect.LoadFromFile("Shaders/colorize.sfx"))
        return EXIT_SUCCESS;

    // Setup the effect parameters
    Effect.SetTexture("framebuffer", sf::Shader::CurrentTexture);
    Effect.SetParameter("grayFraction", 0.5);
    Effect.SetParameter("color", 1.0,1.0,0.0);
    //Effect.SetParameter("framebufferSize",800,600);

    // Start the game loop
    bool Running = true;
    while (Running)
    {
        // Process events
        sf::Event Event;
        while (App.GetEvent(Event))
        {
            // Close window : exit
            if (Event.Type == sf::Event::Closed)
                Running = false;

            // Escape key : exit
            if ((Event.Type == sf::Event::KeyPressed) && (Event.Key.Code == sf::Key::Escape))
                Running = false;
        }

        // Get the mouse position in the range [0, 1]
        float X = App.GetInput().GetMouseX() / static_cast<float>(App.GetWidth());
        float Y = App.GetInput().GetMouseY() / static_cast<float>(App.GetHeight());

        // Update the effect parameters
        //Effect.SetParameter("grayFraction", X);
 
        // Draw the background and apply the post-effect
        renderImage.Clear();
        renderImage.Draw(Background);
        renderImage.Display();

        sf::Sprite screen(renderImage.GetImage());
        App.Draw(screen,Effect);
        App.Display();
    }

    return EXIT_SUCCESS;
}


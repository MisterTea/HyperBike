#include <iostream>
#include <guichan.hpp>
#include <guichan/sfml.hpp>

gcn::SFMLInput* input;
gcn::SFMLGraphics* graphics;
gcn::SFMLImageLoader* imageLoader;

gcn::Gui* gui;
gcn::Container* top;
gcn::ImageFont* font;
gcn::Label* label;

sf::RenderWindow* app;

void init()
{
    app = new sf::RenderWindow(sf::VideoMode(640, 480, 32), "Guichan and SFML Hello World");

    imageLoader = new gcn::SFMLImageLoader();
    gcn::Image::setImageLoader(imageLoader);
    graphics = new gcn::SFMLGraphics(*app);
    input = new gcn::SFMLInput();

    font = new gcn::ImageFont("fixedfont.bmp", " abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");
    gcn::Widget::setGlobalFont(font);

    gui = new gcn::Gui();
    gui->setGraphics(graphics);
    gui->setInput(input);

    top = new gcn::Container();
    top->setDimension(gcn::Rectangle(0, 0, 640, 480));
    gui->setTop(top);

    label = new gcn::Label("Hello World");
    label->setPosition(280, 220);
    top->add(label);
}

void run()
{
    while (app->IsOpened())
    {
        sf::Event event;
        while(app->GetEvent(event))
        {
            if (event.Type == sf::Event::KeyPressed && event.Key.Code == sf::Key::Escape)
            {
                app->Close();
            }
            else if(event.Type == sf::Event::Closed)
            {
                app->Close();
            }
            input->pushEvent(event, app->GetInput());
        }
        app->Clear();

        gui->logic();
        gui->draw();

        app->Display();
    }
}

void halt()
{
    delete label;
    delete font;
    delete top;
    delete gui;

    delete input;
    delete graphics;
    delete imageLoader;

    delete app;
}

int main(int argc, char **argv)
{
    try
    {
        init();
        run();
        halt();
    }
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

    return 1;
}

